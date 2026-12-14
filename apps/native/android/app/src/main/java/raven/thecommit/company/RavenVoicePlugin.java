package raven.thecommit.company;

import android.Manifest;
import android.content.Context;
import android.media.MediaRecorder;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.IOException;

/**
 * AAC voice notes for the page (contract: apps/web/src/native/voice.ts).
 * WebView MediaRecorder on Android is WebM, which iOS cannot play.
 */
@CapacitorPlugin(
    name = "RavenVoice",
    permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone") }
)
public class RavenVoicePlugin extends Plugin {
    private static final int MAX_MS = 600_000;
    private Take take;
    /** The file from the last stop, kept until the page has read it. */
    private File leftover;

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "started");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void started(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) begin(call);
        else call.reject("blocked");
    }

    @PluginMethod
    public void level(PluginCall call) {
        JSObject result = new JSObject();
        result.put("level", currentLevel());
        call.resolve(result);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        call.resolve(stopped());
    }

    @PluginMethod
    public void remove(PluginCall call) {
        discard();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        discard();
    }

    private synchronized double currentLevel() {
        return take == null ? 0 : take.level();
    }

    private synchronized void begin(PluginCall call) {
        discard();
        try {
            take = Take.open(getContext(), MAX_MS);
            call.resolve();
        } catch (SecurityException error) {
            call.reject("blocked");
        } catch (IOException error) {
            call.reject("missing");
        } catch (RuntimeException error) {
            call.reject("busy");
        }
    }

    private synchronized JSObject stopped() {
        Take current = take;
        take = null;
        String path = current == null ? "" : current.finish();
        leftover = path.isEmpty() ? null : current.kept();
        JSObject result = new JSObject();
        result.put("path", path);
        return result;
    }

    private synchronized void discard() {
        Take current = take;
        take = null;
        if (current != null) current.discard();
        if (leftover != null) leftover.delete();
        leftover = null;
    }

    /** One AAC take in the cache. Stopping before the encoder has a frame drops the file. */
    private static final class Take {
        private final MediaRecorder recorder;
        private final File file;
        private boolean closed;

        private Take(MediaRecorder recorder, File file) {
            this.recorder = recorder;
            this.file = file;
        }

        static Take open(Context context, int maxMs) throws IOException {
            File file = new File(context.getCacheDir(), "voice-" + System.currentTimeMillis() + ".m4a");
            MediaRecorder recorder = recorder(context);
            try {
                configure(recorder, file, maxMs);
                recorder.start();
                return new Take(recorder, file);
            } catch (RuntimeException | IOException error) {
                recorder.release();
                file.delete();
                throw error;
            }
        }

        double level() {
            if (closed) return 0;
            return Math.min(1, recorder.getMaxAmplitude() / 32767.0);
        }

        String finish() {
            if (!halt()) {
                file.delete();
                return "";
            }
            return file.getAbsolutePath();
        }

        File kept() {
            return file;
        }

        void discard() {
            halt();
            file.delete();
        }

        private boolean halt() {
            if (!closed) {
                closed = true;
                // stop() throws when the 10 minute cap already ended the take; the file is still good.
                try {
                    recorder.stop();
                } catch (RuntimeException ignored) {
                    // The length check below drops a clip that never got a frame.
                }
                recorder.release();
            }
            return file.isFile() && file.length() > 0;
        }

        private static MediaRecorder recorder(Context context) {
            return Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(context) : new MediaRecorder();
        }

        private static void configure(MediaRecorder recorder, File file, int maxMs) throws IOException {
            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setAudioEncodingBitRate(64_000);
            recorder.setAudioSamplingRate(44_100);
            recorder.setMaxDuration(maxMs);
            recorder.setOutputFile(file.getAbsolutePath());
            recorder.prepare();
        }
    }
}
