package dev.marwane.hexapod;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import org.json.JSONArray;
import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Explicit public-model downloads, isolated from all robot/local-network clients. */
final class OfflineModelStore {
    static final class Spec {
        final String id, title, engine, language, url, sha256, zipRoot;
        final long bytes;
        Spec(String id, String title, String engine, String language, String url, long bytes, String sha256, String zipRoot) {
            this.id=id; this.title=title; this.engine=engine; this.language=language; this.url=url; this.bytes=bytes; this.sha256=sha256; this.zipRoot=zipRoot;
        }
    }
    static final Spec[] SPECS = {
        new Spec("whisper-tiny", "Whisper Tiny", "whisper", "multilingual", "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin", 77691713L, "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21", null),
        new Spec("whisper-base", "Whisper Base", "whisper", "multilingual", "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin", 147951465L, "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe", null),
        new Spec("vosk-en", "Vosk English", "vosk", "en", "https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip", 41205931L, "30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498", "vosk-model-small-en-us-0.15/"),
        new Spec("vosk-fr", "Vosk French", "vosk", "fr", "https://alphacephei.com/vosk/models/vosk-model-small-fr-0.22.zip", 42233323L, "cabf6180e177eb9b3a9a9d43a437bd5e549f3a7d09525e5d69a3fed787be12ad", "vosk-model-small-fr-0.22/")
    };
    private static final class Download {
        final Spec spec;
        final Network network;
        final AtomicBoolean cancelled = new AtomicBoolean();
        volatile long received;
        volatile String phase="downloading";
        volatile HttpsURLConnection connection;
        Download(Spec spec, Network network) { this.spec=spec; this.network=network; }
    }
    private final File root;
    private final ConnectivityManager connectivity;
    private final ExecutorService downloads=Executors.newSingleThreadExecutor();
    private final Set<String> inUse=new HashSet<>();
    private final Map<String,String> errors=new HashMap<>();
    private Download current;
    private boolean closed;

    OfflineModelStore(Context context) {
        connectivity=context.getSystemService(ConnectivityManager.class);
        root=new File(context.getFilesDir(), "speech-models");
        if (!root.isDirectory() && !root.mkdirs()) throw new IllegalStateException("Model storage is unavailable.");
        for (Spec spec:SPECS) {
            try { deleteTree(part(spec)); deleteTree(unpack(spec)); }
            catch (IOException ignored) { /* A subsequent install reports a storage failure. */ }
        }
    }
    static Spec find(String id) {
        for (Spec spec:SPECS) if (spec.id.equals(id)) return spec;
        throw new IllegalArgumentException("Choose a model from the app's model library.");
    }
    File path(Spec spec) { return new File(root, spec.id+(spec.zipRoot==null ? ".bin" : "")); }
    private File part(Spec spec) { return new File(root, spec.id+".part"); }
    private File unpack(Spec spec) { return new File(root, spec.id+".unpack"); }
    boolean installed(Spec spec) {
        File model=path(spec);
        return spec.zipRoot==null ? model.isFile() && model.length()==spec.bytes : new File(model,".ready").isFile() && new File(model,"am/final.mdl").isFile() && new File(model,"conf/model.conf").isFile();
    }
    synchronized boolean acquire(Spec spec) {
        if (closed || !installed(spec) || inUse.contains(spec.id)) return false;
        inUse.add(spec.id); return true;
    }
    synchronized void release(Spec spec) { inUse.remove(spec.id); }
    synchronized JSONArray catalog() {
        JSONArray list=new JSONArray();
        for (Spec spec:SPECS) {
            JSONObject model=new JSONObject();
            try {
                boolean downloading=current!=null && current.spec==spec;
                String error=errors.get(spec.id);
                model.put("id",spec.id).put("title",spec.title).put("engine",spec.engine).put("language",spec.language).put("sizeBytes",spec.bytes)
                    .put("status",downloading ? current.phase : installed(spec) ? "installed" : error!=null ? "error" : "not-installed")
                    .put("downloadedBytes",downloading ? current.received : installed(spec) ? spec.bytes : 0).put("inUse",inUse.contains(spec.id))
                    .put("supported",!spec.engine.equals("whisper") || WhisperEngine.available());
                if (error!=null) model.put("error",error);
                list.put(model);
            } catch (org.json.JSONException ignored) { /* All catalog fields are bounded constants. */ }
        }
        return list;
    }
    synchronized void install(String id) throws IOException { install(id,false); }
    synchronized void install(String id, boolean wifiOnly) throws IOException {
        Spec spec=find(id);
        if (closed) throw new IOException("The model manager has closed. Reopen the app.");
        if (spec.engine.equals("whisper") && !WhisperEngine.available()) throw new IOException("Whisper is unavailable on this processor.");
        if (installed(spec)) return;
        if (current!=null) throw new IOException("Wait for the current model download, or cancel it first.");
        if (root.getUsableSpace() < spec.bytes*(spec.zipRoot==null ? 2 : 7)+20000000L) throw new IOException("Free more phone storage before installing this model.");
        errors.remove(id);
        Network network=null;
        if (wifiOnly) {
            if (connectivity!=null) for (Network candidate:connectivity.getAllNetworks()) {
                NetworkCapabilities capabilities=connectivity.getNetworkCapabilities(candidate);
                if (capabilities!=null && capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) { network=candidate; break; }
            }
            if (network==null) throw new IOException("Connect to Wi-Fi with internet, or turn off Wi-Fi only downloads.");
        }
        Download job=new Download(spec,network); current=job;
        downloads.execute(() -> download(job));
    }
    synchronized void cancelDownload(String id) {
        find(id);
        if (current!=null && current.spec.id.equals(id)) {
            current.cancelled.set(true);
            if (current.connection!=null) current.connection.disconnect();
        }
    }
    synchronized void remove(String id) throws IOException {
        Spec spec=find(id);
        if (inUse.contains(id)) throw new IOException("Stop recognition before removing this model.");
        if (current!=null && current.spec==spec) throw new IOException("Cancel this model's download before removing it.");
        deleteTree(path(spec)); errors.remove(id);
    }
    private HttpsURLConnection connect(Download job) throws IOException {
        URL url=new URL(job.spec.url);
        for (int redirects=0;redirects<8;redirects++) {
            String host=url.getHost().toLowerCase(Locale.ROOT);
            boolean trusted=host.equals("alphacephei.com") || host.equals("huggingface.co") || host.endsWith(".huggingface.co") || host.endsWith(".hf.co");
            if (!url.getProtocol().equals("https") || !trusted || url.getUserInfo()!=null) throw new IOException("The model server returned an unsupported download address.");
            HttpsURLConnection connection=(HttpsURLConnection)(job.network==null ? url.openConnection() : job.network.openConnection(url));
            job.connection=connection;
            connection.setConnectTimeout(15000); connection.setReadTimeout(20000); connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("User-Agent","RoboContol/2.1");
            int code=connection.getResponseCode();
            if (job.cancelled.get()) { connection.disconnect(); throw new IOException("Download cancelled."); }
            if (code>=300 && code<400) {
                String location=connection.getHeaderField("Location"); connection.disconnect();
                if (location==null) throw new IOException("The model server did not supply a download address.");
                url=new URL(url,location); continue;
            }
            if (code!=200) { connection.disconnect(); throw new IOException("Model download failed (HTTP "+code+"). Try again later."); }
            return connection;
        }
        throw new IOException("The model server redirected too many times.");
    }
    private void download(Download job) {
        File temporary=part(job.spec), staging=unpack(job.spec);
        try {
            deleteTree(temporary); deleteTree(staging);
            MessageDigest digest=MessageDigest.getInstance("SHA-256");
            HttpsURLConnection connection=connect(job);
            try (InputStream input=connection.getInputStream(); OutputStream output=new FileOutputStream(temporary)) {
                byte[] buffer=new byte[65536]; int count;
                while ((count=input.read(buffer))!=-1) {
                    if (job.cancelled.get()) throw new IOException("Download cancelled.");
                    job.received+=count;
                    if (job.received>job.spec.bytes) throw new IOException("The model download did not match the expected size.");
                    output.write(buffer,0,count); digest.update(buffer,0,count);
                }
            } finally { connection.disconnect(); }
            if (job.cancelled.get()) throw new IOException("Download cancelled.");
            StringBuilder hash=new StringBuilder(); for (byte value:digest.digest()) hash.append(String.format(Locale.ROOT,"%02x",value & 255));
            if (job.received!=job.spec.bytes || !hash.toString().equals(job.spec.sha256)) throw new IOException("Model verification failed. Retry the download.");
            job.phase="installing";
            if (job.spec.zipRoot!=null) {
                extract(job,temporary,staging);
                if (!new File(staging,"am/final.mdl").isFile() || !new File(staging,"conf/model.conf").isFile()) throw new IOException("This model archive is incomplete.");
                try (FileOutputStream marker=new FileOutputStream(new File(staging,".ready"))) { marker.write(job.spec.sha256.getBytes(StandardCharsets.US_ASCII)); }
                if (job.cancelled.get()) throw new IOException("Download cancelled.");
                deleteTree(path(job.spec));
                if (!staging.renameTo(path(job.spec))) throw new IOException("The model could not be installed in phone storage.");
            } else {
                deleteTree(path(job.spec));
                if (!temporary.renameTo(path(job.spec))) throw new IOException("The model could not be installed in phone storage.");
            }
        } catch (Exception error) {
            synchronized (this) { if (!job.cancelled.get()) errors.put(job.spec.id,error instanceof IOException ? error.getMessage() : "The model download could not finish. Try again."); }
        } finally {
            try { deleteTree(temporary); deleteTree(staging); } catch (IOException ignored) {}
            synchronized (this) { if (current==job) current=null; }
        }
    }
    private void extract(Download job, File archive, File staging) throws IOException {
        if (!staging.mkdirs()) throw new IOException("Model extraction storage is unavailable.");
        String prefix=staging.getCanonicalPath()+File.separator;
        long expanded=0; int files=0;
        try (ZipInputStream zip=new ZipInputStream(new BufferedInputStream(new FileInputStream(archive)))) {
            ZipEntry entry; byte[] buffer=new byte[65536];
            while ((entry=zip.getNextEntry())!=null) {
                if (job.cancelled.get()) throw new IOException("Download cancelled.");
                if (++files>1000 || !entry.getName().startsWith(job.spec.zipRoot)) throw new IOException("Unexpected model archive layout.");
                String name=entry.getName().substring(job.spec.zipRoot.length());
                if (name.isEmpty()) continue;
                File target=new File(staging,name);
                if (!target.getCanonicalPath().startsWith(prefix)) throw new IOException("Invalid model archive path.");
                if (entry.isDirectory()) { if (!target.isDirectory() && !target.mkdirs()) throw new IOException("Cannot create model folder."); continue; }
                File parent=target.getParentFile(); if (parent==null || (!parent.isDirectory() && !parent.mkdirs())) throw new IOException("Cannot create model folder.");
                try (OutputStream output=new FileOutputStream(target)) {
                    int count;
                    while ((count=zip.read(buffer))!=-1) {
                        expanded+=count;
                        if (expanded>job.spec.bytes*6 || job.cancelled.get()) throw new IOException("Model extraction stopped.");
                        output.write(buffer,0,count);
                    }
                }
            }
        }
    }
    private void deleteTree(File file) throws IOException {
        if (!file.exists()) return;
        if (!file.getCanonicalPath().startsWith(root.getCanonicalPath()+File.separator)) throw new IOException("Invalid model storage path.");
        File[] children=file.listFiles(); if (children!=null) for (File child:children) deleteTree(child);
        if (!file.delete()) throw new IOException("Cannot update model storage.");
    }
    synchronized void destroy() {
        closed=true;
        if (current!=null) { current.cancelled.set(true); if (current.connection!=null) current.connection.disconnect(); }
        downloads.shutdownNow();
    }
}
