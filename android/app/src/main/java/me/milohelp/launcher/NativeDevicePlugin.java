package me.milohelp.launcher;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.AlarmClock;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.util.Log;
import android.view.WindowManager;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "NativeDevice",
    permissions = {
        @Permission(
            alias = "location",
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        ),
        @Permission(
            alias = "activity",
            strings = {
                Manifest.permission.ACTIVITY_RECOGNITION
            }
        )
    }
)
public class NativeDevicePlugin extends Plugin implements SensorEventListener {
    private static final String TAG = "MiloNativeDevice";
    private static final String PREFS_STEPS = "milohelp_steps_v1";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private boolean torchOn = false;
    private String torchCameraId = null;
    private float currentWindowBrightness = -1f;

    // Hardware pedometer state
    private SensorManager sensorManager = null;
    private Sensor stepCounterSensor = null;
    private boolean stepListenerRegistered = false;
    private int todaySteps = 0;

    // Find-my-phone ringer
    private Ringtone activeRingtone = null;
    private boolean findRingActive = false;

    @Override
    public void load() {
        super.load();
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            stepCounterSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        }
        todaySteps = loadSavedTodaySteps();
        tryRegisterStepSensor();
    }

    private String getTodayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private int loadSavedTodaySteps() {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_STEPS, Context.MODE_PRIVATE);
            String savedDay = prefs.getString("day", "");
            if (getTodayKey().equals(savedDay)) {
                return Math.max(0, prefs.getInt("todaySteps", 0));
            }
        } catch (Exception ignored) {}
        return 0;
    }

    private boolean hasActivityPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return true;
        }
        return getPermissionState("activity") == PermissionState.GRANTED;
    }

    private void tryRegisterStepSensor() {
        if (stepListenerRegistered || sensorManager == null || stepCounterSensor == null) return;
        if (!hasActivityPermission()) return;
        try {
            sensorManager.registerListener(this, stepCounterSensor, SensorManager.SENSOR_DELAY_UI);
            stepListenerRegistered = true;
        } catch (Exception e) {
            Log.w(TAG, "Step sensor registration failed", e);
        }
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.sensor == null || event.sensor.getType() != Sensor.TYPE_STEP_COUNTER) {
            return;
        }
        float totalSinceBoot = event.values[0];
        String today = getTodayKey();
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_STEPS, Context.MODE_PRIVATE);
        String savedDay = prefs.getString("day", "");
        float baseline = prefs.getFloat("baseline", -1f);

        if (!today.equals(savedDay) || baseline < 0f || totalSinceBoot < baseline) {
            baseline = totalSinceBoot;
            prefs.edit()
                .putString("day", today)
                .putFloat("baseline", baseline)
                .putInt("todaySteps", 0)
                .apply();
            todaySteps = 0;
        } else {
            todaySteps = Math.max(0, Math.round(totalSinceBoot - baseline));
            prefs.edit()
                .putString("day", today)
                .putInt("todaySteps", todaySteps)
                .apply();
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    private String findFlashCameraId() {
        if (torchCameraId != null) return torchCameraId;
        try {
            CameraManager cm = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            if (cm == null) return null;
            for (String id : cm.getCameraIdList()) {
                CameraCharacteristics chars = cm.getCameraCharacteristics(id);
                Boolean hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer lensFacing = chars.get(CameraCharacteristics.LENS_FACING);
                if (Boolean.TRUE.equals(hasFlash) &&
                    (lensFacing == null || lensFacing == CameraCharacteristics.LENS_FACING_BACK)) {
                    torchCameraId = id;
                    return id;
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Unable to inspect camera flash hardware", e);
        }
        return null;
    }

    @PluginMethod
    public void getDeviceStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject ret = new JSObject();

        // Battery level & charging state
        int batteryLevel = -1;
        boolean isCharging = false;
        try {
            Intent batteryStatus = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (batteryStatus != null) {
                int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (level >= 0 && scale > 0) {
                    batteryLevel = Math.round((level * 100f) / scale);
                }
                int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING
                    || status == BatteryManager.BATTERY_STATUS_FULL;
            }
        } catch (Exception e) {
            Log.w(TAG, "Battery read failed", e);
        }
        ret.put("batteryLevel", batteryLevel);
        ret.put("isCharging", isCharging);

        // Network connectivity (Wi-Fi / Cellular / Offline)
        String networkType = "none";
        boolean isOnline = false;
        try {
            ConnectivityManager connMgr = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (connMgr != null) {
                Network active = connMgr.getActiveNetwork();
                if (active != null) {
                    NetworkCapabilities caps = connMgr.getNetworkCapabilities(active);
                    if (caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                        isOnline = true;
                        if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                            networkType = "wifi";
                        } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                            networkType = "cellular";
                        } else {
                            networkType = "other";
                        }
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Network read failed", e);
        }
        ret.put("networkType", networkType);
        ret.put("isOnline", isOnline);

        // Audio volume levels (media + ring)
        int mediaVolume = -1;
        int ringVolume = -1;
        try {
            AudioManager audio = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (audio != null) {
                int curMedia = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
                int maxMedia = Math.max(1, audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
                mediaVolume = Math.round((curMedia * 100f) / maxMedia);

                int curRing = audio.getStreamVolume(AudioManager.STREAM_RING);
                int maxRing = Math.max(1, audio.getStreamMaxVolume(AudioManager.STREAM_RING));
                ringVolume = Math.round((curRing * 100f) / maxRing);
            }
        } catch (Exception e) {
            Log.w(TAG, "AudioManager read failed", e);
        }
        ret.put("mediaVolume", mediaVolume);
        ret.put("ringVolume", ringVolume);

        // Brightness percentage (0..100)
        int brightnessPercent = 70;
        if (currentWindowBrightness >= 0f) {
            brightnessPercent = Math.round(currentWindowBrightness * 100f);
        } else {
            try {
                int sys = Settings.System.getInt(ctx.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, 180);
                brightnessPercent = Math.max(10, Math.min(100, Math.round((sys * 100f) / 255f)));
            } catch (Exception ignored) {}
        }
        ret.put("brightnessPercent", brightnessPercent);

        // Flash hardware availability
        boolean hasFlash = ctx.getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_FLASH)
            && findFlashCameraId() != null;
        ret.put("hasFlash", hasFlash);
        ret.put("torchOn", torchOn);
        ret.put("findRingActive", findRingActive);

        call.resolve(ret);
    }

    @PluginMethod
    public void setScreenBrightness(PluginCall call) {
        Float levelObj = call.getFloat("level", 0.7f);
        float clamped = Math.max(0.15f, Math.min(1.0f, levelObj != null ? levelObj : 0.7f));
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Aktivität nicht verfügbar");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                WindowManager.LayoutParams lp = activity.getWindow().getAttributes();
                lp.screenBrightness = clamped;
                activity.getWindow().setAttributes(lp);
                currentWindowBrightness = clamped;
                JSObject ret = new JSObject();
                ret.put("brightnessPercent", Math.round(clamped * 100f));
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Helligkeit konnte nicht geändert werden: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void adjustVolume(PluginCall call) {
        String streamName = call.getString("stream", "media");
        String direction = call.getString("direction", "up");
        int streamType = "ring".equals(streamName) ? AudioManager.STREAM_RING : AudioManager.STREAM_MUSIC;

        try {
            AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (audio == null) {
                call.reject("AudioManager nicht verfügbar");
                return;
            }
            int max = Math.max(1, audio.getStreamMaxVolume(streamType));
            int cur = audio.getStreamVolume(streamType);
            int target = cur;

            if ("max".equals(direction)) {
                target = max;
                if (streamType == AudioManager.STREAM_RING) {
                    audio.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
                }
            } else if ("up".equals(direction)) {
                int step = Math.max(1, Math.round(max * 0.15f));
                target = Math.min(max, cur + step);
                if (streamType == AudioManager.STREAM_RING) {
                    audio.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
                }
            } else if ("down".equals(direction)) {
                int step = Math.max(1, Math.round(max * 0.15f));
                target = Math.max(0, cur - step);
            }

            audio.setStreamVolume(streamType, target, AudioManager.FLAG_SHOW_UI | AudioManager.FLAG_PLAY_SOUND);

            JSObject ret = new JSObject();
            ret.put("percent", Math.round((target * 100f) / max));
            ret.put("stream", streamName);
            call.resolve(ret);
        } catch (Exception e) {
            Log.w(TAG, "adjustVolume failed", e);
            call.reject("Lautstärke konnte nicht geändert werden: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setTorch(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        JSObject ret = new JSObject();
        try {
            CameraManager cm = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            String cameraId = findFlashCameraId();
            if (cm != null && cameraId != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                cm.setTorchMode(cameraId, enabled);
                torchOn = enabled;
                ret.put("supported", true);
                ret.put("torchOn", torchOn);
                call.resolve(ret);
                return;
            }
        } catch (Exception e) {
            Log.w(TAG, "setTorchMode failed", e);
        }
        torchOn = false;
        ret.put("supported", false);
        ret.put("torchOn", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void playFindPhoneRing(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        Context ctx = getContext();
        try {
            if (!enabled) {
                stopFindPhoneRingInternal();
                JSObject ret = new JSObject();
                ret.put("active", false);
                call.resolve(ret);
                return;
            }

            stopFindPhoneRingInternal();

            // Gently raise alarm/ring volume if muted so the misplaced phone is audible
            AudioManager audio = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (audio != null) {
                int maxAlarm = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM);
                int target = Math.max(1, Math.round(maxAlarm * 0.85f));
                audio.setStreamVolume(AudioManager.STREAM_ALARM, target, 0);
            }

            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (uri == null) {
                uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            }
            activeRingtone = RingtoneManager.getRingtone(ctx, uri);
            if (activeRingtone != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    activeRingtone.setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    );
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    activeRingtone.setLooping(true);
                }
                activeRingtone.play();
            }

            // Also vibrate briefly
            Vibrator vibrator = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = new long[] { 0, 500, 300, 500, 300, 500 };
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1));
                } else {
                    @SuppressWarnings("deprecation")
                    long[] legacyPattern = pattern;
                    vibrator.vibrate(legacyPattern, -1);
                }
            }

            findRingActive = true;
            JSObject ret = new JSObject();
            ret.put("active", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.w(TAG, "playFindPhoneRing failed", e);
            call.reject("Klingelton konnte nicht gestartet werden: " + e.getMessage());
        }
    }

    private void stopFindPhoneRingInternal() {
        try {
            if (activeRingtone != null && activeRingtone.isPlaying()) {
                activeRingtone.stop();
            }
        } catch (Exception ignored) {}
        activeRingtone = null;
        findRingActive = false;
    }

    @PluginMethod
    public void getInstalledApps(PluginCall call) {
        executor.execute(() -> {
            try {
                PackageManager pm = getContext().getPackageManager();
                String myPkg = getContext().getPackageName();
                Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
                mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);

                List<ResolveInfo> resolved = pm.queryIntentActivities(mainIntent, 0);
                List<JSObject> items = new ArrayList<>();
                for (ResolveInfo info : resolved) {
                    if (info.activityInfo == null) continue;
                    String pkg = info.activityInfo.packageName;
                    if (pkg == null || pkg.equals(myPkg)) continue;
                    CharSequence labelCs = info.loadLabel(pm);
                    String label = labelCs != null ? labelCs.toString().trim() : pkg;
                    JSObject item = new JSObject();
                    item.put("packageName", pkg);
                    item.put("label", label);
                    items.add(item);
                }
                Collections.sort(items, Comparator.comparing(o -> o.getString("label", "").toLowerCase(Locale.GERMAN)));

                JSArray arr = new JSArray();
                for (JSObject item : items) {
                    arr.put(item);
                }
                JSObject ret = new JSObject();
                ret.put("apps", arr);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Installierte Apps konnten nicht gelesen werden: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void launchApp(PluginCall call) {
        String packageName = call.getString("packageName", "");
        if (packageName == null || packageName.trim().isEmpty()) {
            call.reject("Kein Paketname angegeben.");
            return;
        }
        try {
            Intent launchIntent = getContext().getPackageManager().getLaunchIntentForPackage(packageName.trim());
            if (launchIntent == null) {
                call.reject("Diese App ist auf dem Gerät nicht installiert.");
                return;
            }
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(launchIntent);
            call.resolve();
        } catch (Exception e) {
            call.reject("App konnte nicht gestartet werden: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getStepCount(PluginCall call) {
        tryRegisterStepSensor();
        JSObject ret = new JSObject();
        ret.put("steps", todaySteps);
        ret.put("sensorAvailable", stepCounterSensor != null);
        ret.put("permissionGranted", hasActivityPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestActivityPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || hasActivityPermission()) {
            tryRegisterStepSensor();
            JSObject ret = new JSObject();
            ret.put("steps", todaySteps);
            ret.put("sensorAvailable", stepCounterSensor != null);
            ret.put("permissionGranted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("activity", call, "activityPermissionCallback");
    }

    @PermissionCallback
    private void activityPermissionCallback(PluginCall call) {
        boolean granted = hasActivityPermission();
        if (granted) {
            tryRegisterStepSensor();
        }
        JSObject ret = new JSObject();
        ret.put("steps", todaySteps);
        ret.put("sensorAvailable", stepCounterSensor != null);
        ret.put("permissionGranted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void startVoiceDictation(PluginCall call) {
        String prompt = call.getString("prompt", "Bitte sprechen Sie jetzt…");
        try {
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE");
            intent.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);
            startActivityForResult(call, intent, "voiceDictationCallback");
        } catch (Exception e) {
            call.reject("Spracherkennung ist auf diesem Gerät nicht verfügbar.");
        }
    }

    @ActivityCallback
    private void voiceDictationCallback(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> matches = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            String spoken = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
            JSObject ret = new JSObject();
            ret.put("text", spoken);
            call.resolve(ret);
        } else {
            JSObject ret = new JSObject();
            ret.put("text", "");
            ret.put("cancelled", true);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void getCurrentLocation(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationPermissionCallback");
            return;
        }
        fetchLocationInternal(call);
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            fetchLocationInternal(call);
        } else {
            call.reject("Standort-Berechtigung wurde abgelehnt.");
        }
    }

    @SuppressWarnings("MissingPermission")
    private void fetchLocationInternal(PluginCall call) {
        Context ctx = getContext();
        LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) {
            call.reject("Standortdienst ist nicht verfügbar.");
            return;
        }

        Location bestLast = null;
        String[] providers = new String[] {
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        };
        for (String provider : providers) {
            try {
                if (lm.isProviderEnabled(provider)) {
                    Location loc = lm.getLastKnownLocation(provider);
                    if (loc != null) {
                        if (bestLast == null || loc.getTime() > bestLast.getTime()) {
                            bestLast = loc;
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        if (bestLast != null && (System.currentTimeMillis() - bestLast.getTime()) < 180_000L) {
            resolveWithGeocode(call, bestLast);
            return;
        }

        final Location fallbackLocation = bestLast;
        final boolean[] completed = new boolean[] { false };
        final Handler handler = new Handler(Looper.getMainLooper());

        String targetProvider = lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
            ? LocationManager.GPS_PROVIDER
            : (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : null);

        if (targetProvider == null) {
            if (fallbackLocation != null) {
                resolveWithGeocode(call, fallbackLocation);
            } else {
                call.reject("GPS und Standortdienst sind ausgeschaltet. Bitte Standort in Android einschalten.");
            }
            return;
        }

        final LocationListener listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                if (completed[0]) return;
                completed[0] = true;
                try {
                    lm.removeUpdates(this);
                } catch (Exception ignored) {}
                resolveWithGeocode(call, location);
            }

            @Override
            public void onStatusChanged(String provider, int status, Bundle extras) {}
            @Override
            public void onProviderEnabled(String provider) {}
            @Override
            public void onProviderDisabled(String provider) {}
        };

        try {
            lm.requestLocationUpdates(targetProvider, 0L, 0f, listener, Looper.getMainLooper());
        } catch (Exception e) {
            if (fallbackLocation != null) {
                resolveWithGeocode(call, fallbackLocation);
            } else {
                call.reject("Standort konnte nicht abgefragt werden: " + e.getMessage());
            }
            return;
        }

        handler.postDelayed(() -> {
            if (completed[0]) return;
            completed[0] = true;
            try {
                lm.removeUpdates(listener);
            } catch (Exception ignored) {}
            if (fallbackLocation != null) {
                resolveWithGeocode(call, fallbackLocation);
            } else {
                call.reject("Kein GPS-Signal gefunden. Bitte kurz ans Fenster gehen oder erneut versuchen.");
            }
        }, 7000L);
    }

    private void resolveWithGeocode(PluginCall call, Location loc) {
        executor.execute(() -> {
            JSObject ret = new JSObject();
            ret.put("latitude", loc.getLatitude());
            ret.put("longitude", loc.getLongitude());
            ret.put("accuracy", Math.round(loc.getAccuracy()));
            ret.put("timestamp", loc.getTime());

            String street = "";
            String city = "";
            String postalCode = "";
            String country = "";
            String formattedAddress = "";

            try {
                if (Geocoder.isPresent()) {
                    Geocoder geocoder = new Geocoder(getContext(), Locale.GERMANY);
                    @SuppressWarnings("deprecation")
                    List<Address> addresses = geocoder.getFromLocation(loc.getLatitude(), loc.getLongitude(), 1);
                    if (addresses != null && !addresses.isEmpty()) {
                        Address addr = addresses.get(0);
                        String thoroughfare = addr.getThoroughfare() != null ? addr.getThoroughfare() : "";
                        String subThoroughfare = addr.getSubThoroughfare() != null ? addr.getSubThoroughfare() : "";
                        street = (thoroughfare + " " + subThoroughfare).trim();
                        city = addr.getLocality() != null
                            ? addr.getLocality()
                            : (addr.getSubAdminArea() != null ? addr.getSubAdminArea() : "");
                        postalCode = addr.getPostalCode() != null ? addr.getPostalCode() : "";
                        country = addr.getCountryName() != null ? addr.getCountryName() : "";

                        StringBuilder sb = new StringBuilder();
                        if (!street.isEmpty()) sb.append(street);
                        if (!postalCode.isEmpty() || !city.isEmpty()) {
                            if (sb.length() > 0) sb.append(", ");
                            sb.append((postalCode + " " + city).trim());
                        }
                        if (sb.length() == 0 && addr.getAddressLine(0) != null) {
                            sb.append(addr.getAddressLine(0));
                        }
                        formattedAddress = sb.toString().trim();
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "Reverse geocode failed (will fall back in JS)", e);
            }

            ret.put("street", street);
            ret.put("city", city);
            ret.put("postalCode", postalCode);
            ret.put("country", country);
            ret.put("formattedAddress", formattedAddress);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void openNavigation(PluginCall call) {
        String destination = call.getString("destination", "");
        Double lat = call.getDouble("lat");
        Double lng = call.getDouble("lng");

        try {
            Intent intent;
            if (lat != null && lng != null) {
                Uri navUri = Uri.parse("google.navigation:q=" + lat + "," + lng);
                intent = new Intent(Intent.ACTION_VIEW, navUri);
            } else if (destination != null && !destination.trim().isEmpty()) {
                Uri navUri = Uri.parse("google.navigation:q=" + Uri.encode(destination.trim()));
                intent = new Intent(Intent.ACTION_VIEW, navUri);
            } else {
                call.reject("Kein Ziel angegeben.");
                return;
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (intent.resolveActivity(getContext().getPackageManager()) != null) {
                getContext().startActivity(intent);
                call.resolve();
                return;
            }
            String q = (lat != null && lng != null)
                ? (lat + "," + lng)
                : Uri.encode(destination.trim());
            Intent geoIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + q));
            geoIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(geoIntent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Karten-App konnte nicht geöffnet werden: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openSystemAlarms(PluginCall call) {
        try {
            Intent intent = new Intent(AlarmClock.ACTION_SHOW_ALARMS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Wecker-App konnte nicht geöffnet werden.");
        }
    }

    @PluginMethod
    public void openSystemWifiSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_WIFI_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("WLAN-Einstellungen konnten nicht geöffnet werden.");
        }
    }

    @PluginMethod
    public void openSystemSoundSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_SOUND_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Ton- & Nachtruhe-Einstellungen konnten nicht geöffnet werden.");
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopFindPhoneRingInternal();
        if (stepListenerRegistered && sensorManager != null) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {}
            stepListenerRegistered = false;
        }
        if (torchOn) {
            try {
                CameraManager cm = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
                String cameraId = findFlashCameraId();
                if (cm != null && cameraId != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    cm.setTorchMode(cameraId, false);
                }
            } catch (Exception ignored) {}
            torchOn = false;
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
