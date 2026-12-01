package io.github.unknown566.unktilz;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * The app's own updates (src/lib/appUpdate.ts): downloads a newer APK from the GitHub release and
 * opens Android's installer for it. Android always asks the person before installing.
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "updates");
        dir.mkdirs();
        return new File(dir, "unktilz.apk");
    }

    /** download({ url, size }): saves the APK, sending "progress" events ({ value: 0–1 }). */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        long expected = call.getLong("size", -1L);
        if (url == null || !url.startsWith("https://")) {
            call.reject("Not an https address");
            return;
        }
        new Thread(() -> {
            File out = apkFile();
            try {
                HttpURLConnection conn = open(url);
                long total = expected > 0 ? expected : conn.getContentLengthLong();
                long got = 0;
                int lastPct = -1;
                try (InputStream in = conn.getInputStream(); OutputStream os = new FileOutputStream(out)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        os.write(buf, 0, n);
                        got += n;
                        int pct = total > 0 ? (int) (got * 100 / total) : -1;
                        if (pct != lastPct) {
                            lastPct = pct;
                            JSObject p = new JSObject();
                            p.put("value", total > 0 ? (double) got / total : 0);
                            notifyListeners("progress", p);
                        }
                    }
                } finally {
                    conn.disconnect();
                }
                if (expected > 0 && got != expected) {
                    out.delete();
                    call.reject("The download is incomplete");
                    return;
                }
                call.resolve();
            } catch (Exception e) {
                out.delete();
                call.reject(e.getMessage() != null ? e.getMessage() : "Download failed", e);
            }
        }).start();
    }

    /** GitHub's download links redirect to another host: follow them (HttpURLConnection won't across hosts). */
    private HttpURLConnection open(String address) throws Exception {
        for (int i = 0; i < 8; i++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(address).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("Accept", "application/octet-stream");
            int code = conn.getResponseCode();
            if (code >= 300 && code < 400) {
                String next = conn.getHeaderField("Location");
                conn.disconnect();
                if (next == null || !next.startsWith("https://")) throw new Exception("Bad redirect");
                address = next;
                continue;
            }
            if (code != 200) {
                conn.disconnect();
                throw new Exception("GitHub answered " + code);
            }
            return conn;
        }
        throw new Exception("Too many redirects");
    }

    /**
     * install(): opens the installer for the downloaded APK. Without the "install unknown apps"
     * permission it opens that setting instead and resolves { needsPermission: true }.
     */
    @PluginMethod
    public void install(PluginCall call) {
        File apk = apkFile();
        if (!apk.exists()) {
            call.reject("Nothing downloaded");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(settings);
            JSObject r = new JSObject();
            r.put("needsPermission", true);
            call.resolve(r);
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        JSObject r = new JSObject();
        r.put("needsPermission", false);
        call.resolve(r);
    }
}
