package me.milohelp.launcher;

import android.os.Build;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.util.Log;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@CapacitorPlugin(name = "NativeTts")
public class NativeTtsPlugin extends Plugin implements TextToSpeech.OnInitListener {
    private static final String TAG = "MiloNativeTts";
    private TextToSpeech tts;
    private boolean ready = false;
    private String pendingText = null;
    private float pendingRate = 0.9f;
    private float pendingPitch = 1.0f;
    private String pendingVoiceId = null;
    private final List<Voice> germanVoices = new ArrayList<>();

    @Override
    public void load() {
        super.load();
        tts = new TextToSpeech(getContext(), this);
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS && tts != null) {
            int langResult = tts.setLanguage(Locale.GERMANY);
            if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                langResult = tts.setLanguage(Locale.GERMAN);
            }
            if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                Log.w(TAG, "German TTS voice missing, falling back to system default locale.");
                tts.setLanguage(Locale.getDefault());
            } else {
                Log.i(TAG, "German Android TextToSpeech initialized successfully.");
            }
            collectGermanVoices();
            ready = true;
            if (pendingText != null) {
                speakInternal(pendingText, pendingRate, pendingPitch, pendingVoiceId);
                pendingText = null;
                pendingVoiceId = null;
            }
        } else {
            Log.e(TAG, "TextToSpeech init failed with status: " + status);
        }
    }

    private void collectGermanVoices() {
        germanVoices.clear();
        if (tts == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return;
        try {
            Set<Voice> all = tts.getVoices();
            if (all == null) return;
            for (Voice v : all) {
                if (v == null || v.getLocale() == null) continue;
                if ("de".equalsIgnoreCase(v.getLocale().getLanguage()) && !v.isNetworkConnectionRequired()) {
                    germanVoices.add(v);
                }
            }
            if (germanVoices.isEmpty()) {
                for (Voice v : all) {
                    if (v != null && v.getLocale() != null && "de".equalsIgnoreCase(v.getLocale().getLanguage())) {
                        germanVoices.add(v);
                    }
                }
            }
            Collections.sort(germanVoices, Comparator.comparing(Voice::getName));
            Log.i(TAG, "Collected " + germanVoices.size() + " German TTS voices.");
        } catch (Exception e) {
            Log.w(TAG, "Could not enumerate Android TTS voices", e);
        }
    }

    private void selectVoiceForProfile(String voiceId) {
        if (tts == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return;
        if (germanVoices.isEmpty()) {
            collectGermanVoices();
        }
        if (germanVoices.isEmpty()) return;

        int slot = 0;
        if ("Zephyr".equalsIgnoreCase(voiceId)) {
            slot = 1;
        } else if ("Puck".equalsIgnoreCase(voiceId)) {
            slot = 2;
        }
        Voice chosen = germanVoices.get(slot % germanVoices.size());
        try {
            tts.setVoice(chosen);
        } catch (Exception e) {
            Log.w(TAG, "setVoice failed for " + voiceId, e);
        }
    }

    private void speakInternal(String text, float rate, float pitch, String voiceId) {
        if (tts == null) return;
        if (voiceId != null && !voiceId.trim().isEmpty()) {
            selectVoiceForProfile(voiceId.trim());
        } else {
            tts.setLanguage(Locale.GERMANY);
        }
        tts.setSpeechRate(rate);
        tts.setPitch(pitch);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "milohelp_" + System.currentTimeMillis());
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        Float rateObj = call.getFloat("rate", 0.9f);
        Float pitchObj = call.getFloat("pitch", 1.0f);
        String voiceId = call.getString("voiceId", null);
        float rate = rateObj != null ? rateObj : 0.9f;
        float pitch = pitchObj != null ? pitchObj : 1.0f;

        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }
        if (ready && tts != null) {
            speakInternal(text.trim(), rate, pitch, voiceId);
        } else {
            pendingText = text.trim();
            pendingRate = rate;
            pendingPitch = pitch;
            pendingVoiceId = voiceId;
            if (tts == null) {
                tts = new TextToSpeech(getContext(), this);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        pendingText = null;
        pendingVoiceId = null;
        if (tts != null) {
            tts.stop();
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
            ready = false;
        }
        super.handleOnDestroy();
    }
}
