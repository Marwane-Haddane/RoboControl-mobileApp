package dev.marwane.hexapod;

import android.util.Base64;
import android.graphics.BitmapFactory;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

/** Separate workers and callback channel: generic HTTP never reaches RobotClient. */
final class ControllerNetwork {
    interface Reply { void send(int id, JSONObject result); }
    private final Reply reply;
    private final LocalHttpClient.SocketMaker sockets;
    private final ExecutorService commands = Executors.newSingleThreadExecutor();
    private final ExecutorService status = Executors.newSingleThreadExecutor();
    private final ExecutorService video = Executors.newSingleThreadExecutor();
    private volatile LocalHttpClient.Response stream;
    private int session;
    private volatile int epoch;
    ControllerNetwork(LocalHttpClient.SocketMaker sockets, Reply reply) { this.sockets = sockets; this.reply = reply; }
    void request(String action, int id, JSONObject request) {
        if (action.equals("controllerCameraStop")) { stop(); success(id, new JSONObject()); return; }
        if (action.equals("controllerHttp")) {
            boolean write = request.has("body");
            int token = epoch;
            (write ? commands : status).execute(() -> {
                if (token != epoch) { failure(id, "Request cancelled when the app left the foreground."); return; }
                try (LocalHttpClient.Response response = LocalHttpClient.open(request.getString("url"), write ? request.getJSONObject("body").toString() : null, sockets)) {
                    if (!response.type.startsWith("application/json")) throw new IOException();
                    JSONObject data = new JSONObject(new String(LocalHttpClient.readBounded(response.body, 16384), StandardCharsets.UTF_8));
                    if (token == epoch) success(id, new JSONObject().put("data", data));
                    else failure(id, "Request cancelled when the app left the foreground.");
                } catch (Exception error) { failure(id, "Local request failed. Check the address, firmware and Wi-Fi. Redirects are blocked."); }
            });
            return;
        }
        if (action.equals("controllerCameraStart")) {
            stop();
            final int token;
            synchronized (this) { token = session; }
            video.execute(() -> {
                LocalHttpClient.Response candidate = null;
                try {
                    candidate = LocalHttpClient.open(request.getString("url"), null, sockets);
                    if (!candidate.type.startsWith("multipart/x-mixed-replace")) throw new IOException();
                    synchronized (this) {
                        if (session != token) { candidate.close(); return; }
                        stream = candidate;
                        success(id, new JSONObject().put("session", token));
                    }
                } catch (Exception error) { if (candidate != null) candidate.close(); failure(id, "Cannot open MJPEG. Check stream URL, format and Wi-Fi."); }
            });
            return;
        }
        if (action.equals("controllerCameraFrame") || action.equals("controllerSnapshot")) {
            video.execute(() -> {
                try {
                    byte[] image;
                    if (action.equals("controllerSnapshot")) {
                        try (LocalHttpClient.Response response = LocalHttpClient.open(request.getString("url"), null, sockets)) {
                            if (!response.type.startsWith("image/jpeg")) throw new IOException();
                            image = LocalHttpClient.readBounded(response.body, LocalHttpClient.MAX_FRAME);
                            if (image.length < 4 || (image[0] & 255) != 255 || (image[1] & 255) != 216 || (image[image.length - 1] & 255) != 217) throw new IOException();
                        }
                    } else {
                        LocalHttpClient.Response current;
                        synchronized (this) {
                            if (request.optInt("session", -1) != session || stream == null) throw new IOException();
                            current = stream;
                        }
                        image = LocalHttpClient.jpeg(current.body);
                    }
                    BitmapFactory.Options bounds = new BitmapFactory.Options(); bounds.inJustDecodeBounds = true;
                    BitmapFactory.decodeByteArray(image, 0, image.length, bounds);
                    if (bounds.outWidth <= 0 || bounds.outHeight <= 0 || bounds.outWidth > 1920 || bounds.outHeight > 1920 || (long) bounds.outWidth * bounds.outHeight > 2073600) throw new IOException();
                    success(id, new JSONObject().put("frame", "data:image/jpeg;base64," + Base64.encodeToString(image, Base64.NO_WRAP)));
                } catch (Exception error) { failure(id, "Camera unavailable. Check power, endpoint and Wi-Fi, then reconnect."); }
            });
            return;
        }
        failure(id, "Unsupported controller request.");
    }
    synchronized void stop() { session++; if (stream != null) stream.close(); stream = null; }
    void pause() { epoch++; stop(); }
    void destroy() { pause(); commands.shutdownNow(); status.shutdownNow(); video.shutdownNow(); }
    private void success(int id, JSONObject extra) { try { extra.put("ok", true); reply.send(id, extra); } catch (JSONException ignored) {} }
    private void failure(int id, String error) { try { reply.send(id, new JSONObject().put("ok", false).put("error", error)); } catch (JSONException ignored) {} }
}
