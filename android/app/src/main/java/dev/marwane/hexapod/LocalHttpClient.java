package dev.marwane.hexapod;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Explicit local HTTP only. Does not change WebView or platform cleartext policy. */
public final class LocalHttpClient {
    public static final int MAX_FRAME = 1024 * 1024;
    public interface SocketMaker { Socket create() throws IOException; }
    public static URI validate(String value) throws IOException {
        try {
            URI uri = new URI(value);
            String host = uri.getHost();
            if (!"http".equals(uri.getScheme()) || host == null || uri.getRawUserInfo() != null || uri.getRawFragment() != null ||
                uri.getPort() == 0 || uri.getPort() > 65535 || !host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}") ||
                value.contains("\\") || value.length() > 1024) throw new IOException();
            String[] parts = host.split("\\.");
            int[] ip = new int[4];
            for (int i = 0; i < 4; i++) {
                ip[i] = Integer.parseInt(parts[i]);
                if (ip[i] > 255 || !String.valueOf(ip[i]).equals(parts[i])) throw new IOException();
            }
            if (!(ip[0] == 10 || (ip[0] == 172 && ip[1] >= 16 && ip[1] <= 31) || (ip[0] == 192 && ip[1] == 168))) throw new IOException();
            return uri;
        } catch (Exception error) { throw new IOException("Use a private IPv4 HTTP address without credentials or fragments."); }
    }
    public static final class Response implements AutoCloseable {
        final Socket socket;
        public final InputStream body;
        public final String type;
        Response(Socket socket, InputStream body, String type) { this.socket = socket; this.body = body; this.type = type; }
        @Override public void close() { try { socket.close(); } catch (IOException ignored) {} }
    }
    public static Response open(String url, String json, SocketMaker maker) throws IOException {
        URI uri = validate(url);
        Socket socket = maker.create();
        try {
            socket.connect(new InetSocketAddress(uri.getHost(), uri.getPort() == -1 ? 80 : uri.getPort()), 4000);
            socket.setSoTimeout(5000);
            byte[] payload = json == null ? new byte[0] : json.getBytes(StandardCharsets.UTF_8);
            if (payload.length > 2048) throw new IOException("Command too large.");
            String path = uri.getRawPath();
            if (path == null || path.isEmpty()) path = "/";
            if (uri.getRawQuery() != null) path += "?" + uri.getRawQuery();
            String headers = (json == null ? "GET " : "POST ") + path + " HTTP/1.1\r\nHost: " + uri.getRawAuthority() +
                "\r\nConnection: close\r\nAccept: */*\r\n" + (json == null ? "" : "Content-Type: application/json\r\nContent-Length: " + payload.length + "\r\n") + "\r\n";
            OutputStream output = socket.getOutputStream();
            output.write(headers.getBytes(StandardCharsets.US_ASCII)); output.write(payload); output.flush();
            InputStream input = new BufferedInputStream(socket.getInputStream());
            String status = line(input, 1024);
            if (!status.matches("HTTP/1\\.[01] 200(?: .*)?")) throw new IOException("Device returned an HTTP error or redirect.");
            Map<String, String> fields = new HashMap<>();
            int count = 0;
            while (true) {
                String field = line(input, 2048);
                count += field.length() + 2;
                if (count > 8192) throw new IOException("Response headers too large.");
                if (field.isEmpty()) break;
                int colon = field.indexOf(':');
                if (colon <= 0) throw new IOException("Malformed HTTP header.");
                String key = field.substring(0, colon).toLowerCase(Locale.ROOT);
                if (fields.containsKey(key) && (key.equals("content-length") || key.equals("transfer-encoding"))) throw new IOException("Duplicate HTTP framing.");
                fields.put(key, field.substring(colon + 1).trim());
            }
            String transfer = fields.get("transfer-encoding");
            if (transfer != null) {
                if (!transfer.equalsIgnoreCase("chunked") || fields.containsKey("content-length")) throw new IOException("Unsupported HTTP framing.");
                input = new ChunkInput(input);
            } else if (fields.containsKey("content-length")) {
                long length;
                try { length = Long.parseLong(fields.get("content-length")); } catch (NumberFormatException error) { throw new IOException("Invalid HTTP length."); }
                if (length < 0) throw new IOException("Invalid HTTP length.");
                input = new LimitedInput(input, length);
            }
            return new Response(socket, input, fields.getOrDefault("content-type", "").toLowerCase(Locale.ROOT));
        } catch (Exception error) {
            try { socket.close(); } catch (IOException ignored) {}
            if (error instanceof IOException) throw (IOException) error;
            throw new IOException("Local device connection failed.");
        }
    }
    public static byte[] readBounded(InputStream input, int limit) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int count;
        while ((count = input.read(buffer)) != -1) {
            if (output.size() + count > limit) throw new IOException("Device response too large.");
            output.write(buffer, 0, count);
        }
        return output.toByteArray();
    }
    public static byte[] jpeg(InputStream input) throws IOException {
        ByteArrayOutputStream frame = new ByteArrayOutputStream();
        int previous = -1;
        for (int scanned = 0; scanned < MAX_FRAME + 16384; scanned++) {
            int value = input.read();
            if (value == -1) throw new EOFException("Camera ended the stream.");
            if (frame.size() == 0) {
                if (previous == 255 && value == 216) { frame.write(255); frame.write(216); }
            } else {
                frame.write(value);
                if (frame.size() > MAX_FRAME) throw new IOException("Camera frame exceeds 1 MiB.");
                if (previous == 255 && value == 217) return frame.toByteArray();
            }
            previous = value;
        }
        throw new IOException("No JPEG frame found.");
    }
    static String line(InputStream input, int limit) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        int value;
        while ((value = input.read()) != -1) {
            if (value == 10) {
                byte[] bytes = buffer.toByteArray();
                if (bytes.length == 0 || bytes[bytes.length - 1] != 13) throw new IOException("Invalid HTTP line.");
                return new String(bytes, 0, bytes.length - 1, StandardCharsets.US_ASCII);
            }
            if (buffer.size() >= limit) throw new IOException("HTTP line too long.");
            buffer.write(value);
        }
        throw new EOFException("Incomplete HTTP response.");
    }
    static final class LimitedInput extends FilterInputStream {
        long remaining;
        LimitedInput(InputStream input, long length) { super(input); remaining = length; }
        @Override public int read() throws IOException {
            if (remaining == 0) return -1;
            int value = in.read(); if (value == -1) throw new EOFException(); remaining--; return value;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            if (remaining == 0) return -1;
            int count = in.read(b, off, (int)Math.min(len, remaining)); if (count == -1) throw new EOFException(); remaining -= count; return count;
        }
    }
    static final class ChunkInput extends InputStream {
        final InputStream input;
        long remaining; boolean end; boolean needCrlf;
        ChunkInput(InputStream input) { this.input = input; }
        @Override public int read() throws IOException {
            if (end) return -1;
            if (remaining == 0) {
                if (needCrlf && !line(input, 2).isEmpty()) throw new IOException("Invalid HTTP chunk.");
                String size = line(input, 128).split(";", 2)[0];
                if (!size.matches("[0-9a-fA-F]{1,8}")) throw new IOException("Invalid chunk length.");
                remaining = Long.parseLong(size, 16);
                if (remaining > 8 * 1024 * 1024) throw new IOException("Chunk too large.");
                if (remaining == 0) { end = true; return -1; }
                needCrlf = true;
            }
            int value = input.read(); if (value == -1) throw new EOFException(); remaining--; return value;
        }
    }
}
