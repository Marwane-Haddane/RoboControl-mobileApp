package dev.marwane.hexapod;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class LocalHttpTest {
    static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    interface Action { void run() throws Exception; }
    static void rejects(Action action) throws Exception { boolean failed = false; try { action.run(); } catch (IOException e) { failed = true; } check(failed, "Expected rejection"); }
    static void response(byte[] bytes, String body, ActionOnResponse action) throws Exception {
        try (ServerSocket server = new ServerSocket(0)) {
            ExecutorService executor = Executors.newSingleThreadExecutor();
            Future<?> peer = executor.submit(() -> {
                try (Socket socket = server.accept()) {
                    InputStream input = socket.getInputStream();
                    String request = LocalHttpClient.line(input, 2048);
                    check(request.equals(body == null ? "GET /test HTTP/1.1" : "POST /test HTTP/1.1"), "Request method");
                    String line; int length = 0;
                    while (!(line = LocalHttpClient.line(input, 2048)).isEmpty()) if (line.startsWith("Content-Length: ")) length = Integer.parseInt(line.substring(16));
                    if (body != null) check(new String(input.readNBytes(length), StandardCharsets.UTF_8).equals(body), "UTF-8 JSON body");
                    // Deliberately fragment the status line and headers over TCP writes.
                    OutputStream output = socket.getOutputStream(); output.write(bytes, 0, 5); output.flush();
                    Thread.sleep(10); output.write(bytes, 5, bytes.length - 5); output.flush();
                } catch (Exception e) { throw new RuntimeException(e); }
            });
            LocalHttpClient.SocketMaker maker = () -> new Socket() {
                @Override public void connect(SocketAddress ignored, int timeout) throws IOException { super.connect(new InetSocketAddress("127.0.0.1", server.getLocalPort()), timeout); }
            };
            try { action.run(maker); peer.get(3, TimeUnit.SECONDS); } finally { executor.shutdownNow(); }
        }
    }
    interface ActionOnResponse { void run(LocalHttpClient.SocketMaker maker) throws Exception; }
    public static void main(String[] args) throws Exception {
        for (String bad : new String[]{"http://127.0.0.1", "http://8.8.8.8", "http://host.local", "http://192.168.01.1", "http://user:pass@192.168.1.1", "http://192.168.1.1:0", "https://192.168.1.1", "http://172.32.1.1", "http://192.168.1.1/#fragment", "http://192.168.1.1/\r\nInjected: yes"}) rejects(() -> LocalHttpClient.validate(bad));
        for (String good : new String[]{"http://10.0.0.1", "http://192.168.1.1:81/stream", "http://172.31.255.255/snapshot"}) LocalHttpClient.validate(good);
        String body = "{\"command\":\"key\",\"key\":\"é\"}";
        response("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 11\r\n\r\n{\"ok\":true}".getBytes(StandardCharsets.US_ASCII), body, maker -> {
            try (LocalHttpClient.Response result = LocalHttpClient.open("http://192.168.1.2/test", body, maker)) {
                check(result.type.equals("application/json"), "JSON type");
                check(new String(LocalHttpClient.readBounded(result.body, 100), StandardCharsets.UTF_8).equals("{\"ok\":true}"), "POST response");
            }
        });
        byte[] jpeg = {(byte)255, (byte)216, 1, 2, (byte)255, (byte)217};
        ByteArrayOutputStream chunks = new ByteArrayOutputStream();
        chunks.write("HTTP/1.1 200 OK\r\nContent-Type: multipart/x-mixed-replace;boundary=frame\r\nTransfer-Encoding: chunked\r\n\r\n".getBytes());
        byte[] prefix = "--frame\r\nContent-Type: image/jpeg\r\n\r\n".getBytes();
        byte[] multipart = new byte[prefix.length + jpeg.length]; System.arraycopy(prefix, 0, multipart, 0, prefix.length); System.arraycopy(jpeg, 0, multipart, prefix.length, jpeg.length);
        for (byte value : multipart) { chunks.write("1\r\n".getBytes()); chunks.write(value); chunks.write("\r\n".getBytes()); }
        chunks.write("0\r\n\r\n".getBytes());
        response(chunks.toByteArray(), null, maker -> { try (LocalHttpClient.Response result = LocalHttpClient.open("http://192.168.1.2/test", null, maker)) { check(Arrays.equals(LocalHttpClient.jpeg(result.body), jpeg), "Chunked multipart JPEG across chunk boundaries"); } });
        for (String invalid : new String[]{"HTTP/1.1 302 Found\r\nLocation: http://8.8.8.8/\r\n\r\n", "HTTP/1.1 200 OK\r\nContent-Length: 1\r\nContent-Length: 2\r\n\r\n", "HTTP/1.1 200 OK\r\nTransfer-Encoding: gzip\r\n\r\n"})
            response(invalid.getBytes(), null, maker -> rejects(() -> LocalHttpClient.open("http://192.168.1.2/test", null, maker)));
        rejects(() -> LocalHttpClient.readBounded(new ByteArrayInputStream(new byte[20]), 10));
        rejects(() -> LocalHttpClient.jpeg(new ByteArrayInputStream(new byte[]{(byte)255, (byte)216, 1})));
        System.out.println("Local HTTP tests passed: private-address scope, JSON POST, fragmented headers, chunked MJPEG, redirects, invalid framing and size limits.");
    }
}
