package dev.marwane.hexapod;

import android.app.Activity;
import android.Manifest;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.os.*;
import android.graphics.Color;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.net.*;
import android.provider.Settings;
import android.bluetooth.*;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import androidx.webkit.WebViewAssetLoader;
import org.json.*;
import java.io.*;
import java.net.Socket;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.UUID;

public final class MainActivity extends Activity {
    private WebView web;
    private Runnable unregisterBack;
    private boolean backPending;
    private VoiceController speech;
    private OfflineVoiceController offlineSpeech;
    private ControllerNetwork controllers;
    private final RobotClient robot=new RobotClient();
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final ExecutorService serialWorker=Executors.newSingleThreadExecutor();
    private final Handler mainHandler=new Handler(Looper.getMainLooper());
    private final AtomicInteger epoch=new AtomicInteger();
    private BluetoothSocket bluetoothSocket;
    private int bluetoothSession;
    private volatile int pendingBluetoothListId=-1;
    private static final int REQUEST_BLUETOOTH_CONNECT=71;
    private static final UUID SPP_UUID=UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 33) registerModernBack();
        speech = new VoiceController(this, this::respondDevice);
        offlineSpeech = new OfflineVoiceController(this, this::respondDevice, this::respondVoiceProgress);
        controllers = new ControllerNetwork(MainActivity.this::wifiSocket, (id, result) -> {
            String script = "window.__controllerResult && window.__controllerResult(" + id + "," + result + ")";
            runOnUiThread(() -> { if (web != null) web.evaluateJavascript(script, null); });
        });
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().setStatusBarColor(Color.WHITE); getWindow().setNavigationBarColor(Color.WHITE);
        FrameLayout root=new FrameLayout(this); root.setBackgroundColor(Color.WHITE);
        web=new WebView(this);
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);web.setBackgroundColor(Color.WHITE);
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));setContentView(root);
        root.setOnApplyWindowInsetsListener((v,insets)->{
            if(Build.VERSION.SDK_INT>=30) {android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);}
            else v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        WebSettings options=web.getSettings();options.setJavaScriptEnabled(true);options.setDomStorageEnabled(true);
        options.setAllowFileAccess(false);options.setAllowContentAccess(false);options.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);options.setSupportMultipleWindows(false);
        WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request) {
                WebResourceResponse local=loader.shouldInterceptRequest(request.getUrl());
                return local!=null?local:new WebResourceResponse("text/plain","UTF-8",403,"Blocked",null,new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return !isLocal(request.getUrl());}
            @Override public void onReceivedSslError(WebView view,SslErrorHandler handler,android.net.http.SslError error){handler.cancel();}
        });
        web.addJavascriptInterface(new Bridge(),"HexapodNative");
        web.loadUrl("https://appassets.androidplatform.net/native.html");
    }
    @android.annotation.TargetApi(33)
    private void registerModernBack() {
        android.window.OnBackInvokedCallback callback = this::handleAppBack;
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, callback);
        unregisterBack = () -> getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(callback);
    }
    // API 26–32 fallback. API 33+ uses the registered OnBackInvokedCallback.
    @android.annotation.SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { handleAppBack(); }
    private void handleAppBack() {
        if (backPending) return;
        if (web == null) { leaveFromHome(); return; }
        backPending = true;
        web.evaluateJavascript("window.__robocontolBack ? window.__robocontolBack() : false", result -> {
            backPending = false;
            if (!"true".equals(result) && !isFinishing()) leaveFromHome();
        });
    }
    private void leaveFromHome() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (!moveTaskToBack(true)) finish();
        } else {
            super.onBackPressed();
        }
    }
    private boolean isLocal(Uri uri){return "https".equals(uri.getScheme())&&"appassets.androidplatform.net".equals(uri.getHost());}
    private Socket wifiSocket() throws IOException {
        ConnectivityManager manager=(ConnectivityManager)getSystemService(CONNECTIVITY_SERVICE);
        for(Network network:manager.getAllNetworks()) {
            NetworkCapabilities caps=manager.getNetworkCapabilities(network);
            if(caps!=null&&caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI))return network.getSocketFactory().createSocket();
        }
        throw new IOException("Join the robot’s Wi-Fi network first");
    }
    private final class Bridge {
        @JavascriptInterface public void request(String raw) {
            try {
                JSONObject request=new JSONObject(raw);int id=request.getInt("id");String action=request.getString("action");
                if (action.startsWith("controller")) { controllers.request(action, id, request); return; }
                if(action.equals("openDeveloperLinkedIn")) {
                    runOnUiThread(() -> {
                        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://ma.linkedin.com/in/marwane-haddane"))); }
                        catch (android.content.ActivityNotFoundException ignored) { }
                    });
                    return;
                }
                if(action.equals("wifi")) {runOnUiThread(()->startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS)));return;}
                if(action.equals("orientation")) {
                    boolean landscape="landscape".equals(request.optString("orientation","portrait"));
                    runOnUiThread(()->setRequestedOrientation(landscape?ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
                    return;
                }
                if(action.equals("bluetoothSettings")) {runOnUiThread(()->startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)));return;}
                if (action.startsWith("voice")) {
                    runOnUiThread(() -> handleVoiceAction(action, id, request));
                    return;
                }
                if(action.equals("bluetoothDevices")) {listBluetoothDevices(id);return;}
                if(action.equals("connectBluetooth")) {connectBluetooth(id,request.getString("address"));return;}
                if(action.equals("disconnectBluetooth")) {closeBluetooth();respondDevice(id,true,null,null);return;}
                if(action.equals("sendText")) {sendBluetoothText(id,request.getInt("session"),request.getString("text"));return;}
                if(action.equals("copyProject")) {copyText(id,request.getString("text"),"RoboContol project",24000);return;}
                if(action.equals("copyCode")) {copyText(id,request.getString("text"),"RoboContol example code",256000);return;}
                if(action.equals("disconnect")){epoch.incrementAndGet();robot.close();respond(id,new int[0],null);return;}
                final int token=action.equals("connect")?epoch.incrementAndGet():epoch.get();
                if(action.equals("connect"))robot.close();
                worker.execute(()->{
                    try {
                        if(token!=epoch.get())throw new IOException("Connection cancelled");
                        if(action.equals("connect")) {
                            robot.connect(request.getString("host"),request.getInt("port"),MainActivity.this::wifiSocket);
                            if(token!=epoch.get()){robot.close();throw new IOException("Connection cancelled");}
                            respond(id,new int[0],null);
                        } else if(action.equals("command")) {
                            JSONArray values=request.getJSONArray("payload");int[] data=new int[values.length()];
                            for(int i=0;i<data.length;i++)data[i]=values.getInt(i);
                            int[] reply=robot.exchange(data);if(token!=epoch.get())throw new IOException("Connection cancelled");respond(id,reply,null);
                        } else throw new IOException("Unknown action");
                    } catch(Exception error) {robot.close();respond(id,null,message(error));}
                });
            } catch(Exception ignored) { /* Only the bundled, CSP-restricted app can access this bridge. */ }
        }
    }
    private void listBluetoothDevices(int id) {
        if(Build.VERSION.SDK_INT>=31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)!=PackageManager.PERMISSION_GRANTED) {
            pendingBluetoothListId=id;
            runOnUiThread(()->requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT},REQUEST_BLUETOOTH_CONNECT));
            return;
        }
        serialWorker.execute(()->{
            try {
                BluetoothAdapter adapter=BluetoothAdapter.getDefaultAdapter();
                if(adapter==null)throw new IOException("This phone does not have Bluetooth");
                JSONArray devices=new JSONArray();
                for(BluetoothDevice device:adapter.getBondedDevices()) {
                    JSONObject item=new JSONObject();item.put("name",device.getName()==null?"Bluetooth device":device.getName());item.put("address",device.getAddress());devices.put(item);
                }
                JSONObject result=new JSONObject();result.put("ok",true);result.put("devices",devices);respondRawDevice(id,result);
            } catch(Exception error) {respondDevice(id,false,message(error),null);}
        });
    }
    private void connectBluetooth(int id, String address) {
        if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
            respondDevice(id, false, "Allow Nearby devices access, then refresh and connect again.", null);
            return;
        }
        synchronized (this) {
            closeBluetooth();
            bluetoothSession = id;
        }
        serialWorker.execute(() -> {
            BluetoothSocket candidate = null;
            try {
                BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
                if (adapter == null || !adapter.isEnabled()) throw new IOException("Turn on Bluetooth first.");
                BluetoothDevice device = adapter.getRemoteDevice(address);
                if (device.getBondState() != BluetoothDevice.BOND_BONDED) throw new IOException("Pair this device in Android Bluetooth settings first.");
                String name = device.getName();
                candidate = device.createRfcommSocketToServiceRecord(SPP_UUID);
                synchronized (this) {
                    if (bluetoothSession != id) { closeSocket(candidate); return; }
                    bluetoothSocket = candidate;
                }
                BluetoothSocket connecting = candidate;
                Runnable timeout = () -> closeSocket(connecting);
                mainHandler.postDelayed(timeout, 12000);
                try { candidate.connect(); }
                finally { mainHandler.removeCallbacks(timeout); }
                JSONObject extra = new JSONObject();
                extra.put("name", name == null ? "Bluetooth serial" : name);
                synchronized (this) {
                    if (bluetoothSession != id) return;
                    respondDevice(id, true, null, extra);
                    startBluetoothReader(candidate, id);
                }
            } catch (Exception error) {
                closeSocket(candidate);
                synchronized (this) {
                    if (bluetoothSession != id) return;
                    closeBluetooth();
                    String reason = candidate == null && error.getMessage() != null ? error.getMessage()
                        : "Connection failed. Check the paired device is nearby and supports Bluetooth Classic SPP.";
                    respondDevice(id, false, reason, null);
                }
            }
        });
    }
    private void startBluetoothReader(BluetoothSocket socket, int session) {
        Thread reader = new Thread(() -> {
            try (Reader input = new InputStreamReader(socket.getInputStream(), java.nio.charset.StandardCharsets.UTF_8)) {
                char[] buffer = new char[512];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    synchronized (this) {
                        if (bluetoothSession != session || bluetoothSocket != socket) return;
                    }
                    JSONObject extra = new JSONObject();
                    extra.put("session", session);
                    extra.put("text", new String(buffer, 0, count));
                    respondDevice(-5, true, null, extra);
                }
            } catch (IOException | JSONException ignored) {
                // A serial link can close without a final message.
            } finally {
                reportBluetoothClosed(socket, session);
            }
        }, "BluetoothSerialReader");
        reader.setDaemon(true);
        reader.start();
    }
    private void sendBluetoothText(int id, int session, String text) {
        if (text.length() > 514) { respondDevice(id, false, "Command is too long.", null); return; }
        serialWorker.execute(() -> {
            BluetoothSocket socket;
            synchronized (this) {
                if (bluetoothSession != session || bluetoothSocket == null) {
                    respondDevice(id, false, "Connect a Bluetooth serial device first.", null);
                    return;
                }
                socket = bluetoothSocket;
            }
            try {
                OutputStream output = socket.getOutputStream();
                output.write(text.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                output.flush();
                respondDevice(id, true, null, null);
            } catch (IOException error) {
                respondDevice(id, false, "Command could not be written to the serial link.", null);
                reportBluetoothClosed(socket, session);
            }
        });
    }
    private synchronized void reportBluetoothClosed(BluetoothSocket socket, int session) {
        if (bluetoothSocket != socket || bluetoothSession != session) return;
        closeBluetooth();
        JSONObject extra = new JSONObject();
        try { extra.put("session", session); } catch (JSONException ignored) { return; }
        respondDevice(-6, false, "Bluetooth connection lost. Reconnect before sending commands.", extra);
    }
    private synchronized void closeBluetooth() {
        BluetoothSocket socket = bluetoothSocket;
        bluetoothSocket = null;
        bluetoothSession = 0;
        closeSocket(socket);
    }
    private void closeSocket(BluetoothSocket socket) {
        if (socket != null) try { socket.close(); } catch (IOException ignored) {}
    }
    private void copyText(int id, String text, String label, int maxLength) {
        runOnUiThread(() -> {
            try {
                ClipboardManager clipboard = getSystemService(ClipboardManager.class);
                if (clipboard == null || text.length() > maxLength) { respondDevice(id, false, null, null); return; }
                clipboard.setPrimaryClip(ClipData.newPlainText(label, text));
                respondDevice(id, true, null, null);
            } catch (RuntimeException error) {
                respondDevice(id, false, null, null);
            }
        });
    }
    private void handleVoiceAction(String action, int id, JSONObject request) {
        String locale = request.optString("locale", "en-US");
        switch (action) {
            case "voiceListen":
                String provider=request.optString("provider", request.optBoolean("offline") ? "offline" : "system");
                if (offlineSpeech.busy()) { respondDevice(id,false,"Finish the current offline speech session first.",null); break; }
                if (provider.startsWith("whisper-") || provider.startsWith("vosk-")) {
                    if (speech.busy()) respondDevice(id,false,"Finish the current speech session first.",null);
                    else offlineSpeech.listen(id,provider,locale);
                }
                else speech.listen(id,locale,provider.equals("offline"));
                break;
            case "voiceCancel": speech.cancel(request.optInt("session")); offlineSpeech.cancel(request.optInt("session")); break;
            case "voiceStopRecording": offlineSpeech.stopRecording(id); break;
            case "voiceModels":
            case "voiceInstallModel":
            case "voiceRemoveModel":
            case "voiceSetDownloadPolicy":
            case "voiceCancelDownload": offlineSpeech.modelAction(action,id,request.optString("model"),request.optBoolean("wifiOnly",true)); break;
            case "voiceModel": speech.modelStatus(id, locale); break;
            case "voiceDownload": speech.downloadModel(id, locale); break;
            case "voiceSettings": speech.openSettings(id, request.optBoolean("voices")); break;
            case "voiceSpeak":
                if (offlineSpeech.busy()) respondDevice(id,false,"Finish recognition before playing speech.",null);
                else speech.speak(id,locale,request.optString("text"));
                break;
            default: respondDevice(id, false, "Unknown voice action.", null);
        }
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if (requestCode == VoiceController.SYSTEM_RECOGNITION) speech.systemResult(resultCode, data);
    }
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults) {
        super.onRequestPermissionsResult(requestCode,permissions,grantResults);
        if (requestCode == VoiceController.MICROPHONE_PERMISSION) {
            speech.microphonePermissionResult(grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED);
        }
        if (requestCode == OfflineVoiceController.MICROPHONE_PERMISSION) {
            offlineSpeech.microphonePermissionResult(grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED);
        }
        if(requestCode==REQUEST_BLUETOOTH_CONNECT) {
            int id=pendingBluetoothListId;pendingBluetoothListId=-1;
            if(grantResults.length>0&&grantResults[0]==PackageManager.PERMISSION_GRANTED)listBluetoothDevices(id);
            else respondDevice(id,false,"Nearby devices permission is needed to list paired Bluetooth devices.",null);
        }
    }
    private void respondVoiceProgress(int id, String phase) {
        String script="window.dispatchEvent(new CustomEvent('voice-progress',{detail:{id:"+id+",phase:"+JSONObject.quote(phase)+"}}))";
        runOnUiThread(() -> { if (web!=null) web.evaluateJavascript(script,null); });
    }
    private void respondDevice(int id,boolean ok,String error,JSONObject extra) {
        try {JSONObject result=new JSONObject();result.put("ok",ok);if(error!=null)result.put("error",error);if(extra!=null){java.util.Iterator<String> keys=extra.keys();while(keys.hasNext()){String key=keys.next();result.put(key,extra.get(key));}}respondRawDevice(id,result);}catch(Exception ignored){}
    }
    private void respondRawDevice(int id,JSONObject result) {
        String script="window.__deviceResult && window.__deviceResult("+id+","+result.toString()+")";
        runOnUiThread(()->{if(web!=null)web.evaluateJavascript(script,null);});
    }
    private String message(Exception error) {
        if (error instanceof java.net.SocketTimeoutException) {
            return "Robot did not respond. Check its power and Wi-Fi, then reconnect.";
        }
        if (error instanceof java.net.ConnectException) {
            return "Cannot reach the robot. Join Freenove Hexapod Robot Wi-Fi and retry.";
        }
        return error.getMessage()!=null?error.getMessage():"Connection lost. Reconnect before moving.";
    }
    private void respond(int id,int[] values,String error) {
        try {
            JSONObject data=new JSONObject();data.put("ok",error==null);
            if(error!=null)data.put("error",error);else{JSONArray array=new JSONArray();for(int value:values)array.put(value);data.put("data",array);}
            String script="window.__hexapodResult && window.__hexapodResult("+id+","+data+")";
            runOnUiThread(()->{if(web!=null)web.evaluateJavascript(script,null);});
        } catch(JSONException ignored){}
    }
    @Override protected void onPause(){controllers.pause();speech.pause();offlineSpeech.pause();epoch.incrementAndGet();robot.close();if(web!=null)web.evaluateJavascript("window.dispatchEvent(new Event('hexapod-background'))",null);super.onPause();}
    @Override protected void onDestroy(){if(unregisterBack!=null){unregisterBack.run();unregisterBack=null;}controllers.destroy();speech.destroy();offlineSpeech.destroy();epoch.incrementAndGet();robot.close();closeBluetooth();serialWorker.shutdownNow();worker.shutdownNow();if(web!=null){web.removeJavascriptInterface("HexapodNative");web.destroy();web=null;}super.onDestroy();}
}
