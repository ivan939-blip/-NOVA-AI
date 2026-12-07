package ai.nova.studio;

import android.Manifest;
import android.content.Intent;
import android.content.ContentValues;
import android.content.ContentResolver;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import java.io.OutputStream;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class MainActivity extends BridgeActivity {
  private TextToSpeech tts;
  private long speechSerial=0;
  private String activeSpeechId="";
  private void emitSpeech(String type,String value,String id){
    runOnUiThread(()->{if(id!=null&&id.equals(activeSpeechId))emit(type,value);});
  }
  private SpeechRecognizer recognizer;
  private boolean cancelled = false;
  private final android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());

  @Override public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    tts = new TextToSpeech(this, status -> {
      if (status == TextToSpeech.SUCCESS) {
        Locale ukrainian = new Locale("uk", "UA");
        int support = tts.isLanguageAvailable(ukrainian);
        if (support >= TextToSpeech.LANG_AVAILABLE) {
          tts.setLanguage(ukrainian);
          java.util.Set<android.speech.tts.Voice> voices = tts.getVoices();
          android.speech.tts.Voice preferred = null;
          if (voices != null) {
            for (android.speech.tts.Voice voice : voices) {
              if (!"uk".equals(voice.getLocale().getLanguage())) continue;
              if (preferred == null || (voice.getQuality() > preferred.getQuality()
                  && voice.getLatency() <= android.speech.tts.Voice.LATENCY_NORMAL)) {
                preferred = voice;
              }
            }
          }
          if (preferred != null) tts.setVoice(preferred);
        }
        tts.setSpeechRate(0.95f);
        tts.setPitch(1.10f);
      }
    });
    handler.postDelayed(() -> {
      WebView web = getBridge().getWebView();
      if (web != null) { web.addJavascriptInterface(new VoiceBridge(), "NovaVoice"); emit("apps-ready", ""); }
    }, 250);
  }
  private void emit(String type, String value) {
    String js = "window.dispatchEvent(new CustomEvent('nova-native-voice',{detail:{type:"+
      org.json.JSONObject.quote(type)+",value:"+org.json.JSONObject.quote(value)+"}}));";
    runOnUiThread(() -> { if(getBridge()!=null && getBridge().getWebView()!=null) getBridge().getWebView().evaluateJavascript(js,null); });
  }
  private String launchPackage(String packageName) {
    Intent launch=getPackageManager().getLaunchIntentForPackage(packageName);
    if(launch==null)return null;
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    startActivity(launch); return "ok";
  }
  private String openApplication(String id) {
    final String[] result={"{\"ok\":false,\"error\":\"Програма недоступна на цьому телефоні.\"}"};
    CountDownLatch latch=new CountDownLatch(1);
    runOnUiThread(() -> { try {
      String label=null, launched=null;
      if("chrome".equals(id)){label="Google Chrome";launched=launchPackage("com.android.chrome");}
      else if("youtube".equals(id)){label="YouTube";launched=launchPackage("com.google.android.youtube");}
      else if("maps".equals(id)){label="Google Maps";launched=launchPackage("com.google.android.apps.maps");}
      else if("settings".equals(id)){label="Налаштування";startActivity(new Intent(Settings.ACTION_SETTINGS));launched="ok";}
      if(launched!=null)result[0]="{\"ok\":true,\"label\":"+org.json.JSONObject.quote(label)+"}";
    } catch(Exception ignored) {} finally { latch.countDown(); } });
    try { latch.await(3,TimeUnit.SECONDS); } catch(InterruptedException ignored) { Thread.currentThread().interrupt(); }
    return result[0];
  }
  public class VoiceBridge {

    @JavascriptInterface public String saveDocument(String kind,String encoded) {
      if(Build.VERSION.SDK_INT<29)return "ANDROID_VERSION";
      if(encoded==null||encoded.length()>4000000)return "INVALID_FILE";
      String mime;
      if("docx".equals(kind))mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      else if("xlsx".equals(kind))mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      else if("pdf".equals(kind))mime="application/pdf";
      else return "INVALID_FORMAT";
      Uri uri=null;
      ContentResolver resolver=getContentResolver();
      try {
        byte[] bytes=Base64.decode(encoded,Base64.DEFAULT);
        if(bytes.length<22||bytes.length>3000000)return "INVALID_FILE";
        if("pdf".equals(kind)){
          if(bytes[0]!=0x25||bytes[1]!=0x50||bytes[2]!=0x44||bytes[3]!=0x46||bytes[4]!=0x2d)return "INVALID_FILE";
        }else if(bytes[0]!=0x50||bytes[1]!=0x4b||bytes[2]!=3||bytes[3]!=4)return "INVALID_FILE";
        ContentValues values=new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME,"NOVA-"+System.currentTimeMillis()+"."+kind);
        values.put(MediaStore.Downloads.MIME_TYPE,mime);
        values.put(MediaStore.Downloads.RELATIVE_PATH,Environment.DIRECTORY_DOWNLOADS+"/NOVA AI");
        values.put(MediaStore.Downloads.IS_PENDING,1);
        uri=resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);
        if(uri==null)return "SAVE_FAILED";
        try(OutputStream stream=resolver.openOutputStream(uri)){
          if(stream==null)throw new Exception("No output stream");
          stream.write(bytes);
        }
        ContentValues ready=new ContentValues();
        ready.put(MediaStore.Downloads.IS_PENDING,0);
        if(resolver.update(uri,ready,null,null)!=1)throw new Exception("Cannot publish file");
        return "OK";
      }catch(Exception e){
        if(uri!=null)try{resolver.delete(uri,null,null);}catch(Exception ignored){}
        return "SAVE_FAILED";
      }
    }
    @JavascriptInterface public String saveGalleryBackup(String json) {
      if(Build.VERSION.SDK_INT<29)return "ANDROID_VERSION";
      if(json==null||json.length()>34*1024*1024||!json.startsWith("{\"format\":\"nova-image-library\",\"version\":1,\"items\":["))return "INVALID_FILE";
      Uri uri=null; ContentResolver resolver=getContentResolver();
      try {
        byte[] bytes=json.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        if(bytes.length>34*1024*1024)return "INVALID_FILE";
        ContentValues values=new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME,"NOVA-Library-"+System.currentTimeMillis()+".json");
        values.put(MediaStore.Downloads.MIME_TYPE,"application/json");
        values.put(MediaStore.Downloads.RELATIVE_PATH,Environment.DIRECTORY_DOWNLOADS+"/NOVA AI");
        values.put(MediaStore.Downloads.IS_PENDING,1);
        uri=resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);
        if(uri==null)return "SAVE_FAILED";
        try(OutputStream stream=resolver.openOutputStream(uri)){
          if(stream==null)throw new Exception("Cannot open backup destination");
          stream.write(bytes);
        }
        ContentValues ready=new ContentValues();ready.put(MediaStore.Downloads.IS_PENDING,0);
        if(resolver.update(uri,ready,null,null)!=1)throw new Exception("Cannot publish backup");
        return "OK";
      }catch(Exception e){if(uri!=null)try{resolver.delete(uri,null,null);}catch(Exception ignored){}return "SAVE_FAILED";}
    }
    @JavascriptInterface public String saveImage(String dataUrl) {
      Uri uri = null;
      ContentResolver resolver = getContentResolver();
      try {
        if(dataUrl == null || dataUrl.length() > 24000100) return "INVALID_IMAGE";
        int comma = dataUrl.indexOf(',');
        if(comma < 0) return "INVALID_IMAGE";
        String header = dataUrl.substring(0,comma);
        String mime, ext;
        if("data:image/jpeg;base64".equals(header)){mime="image/jpeg";ext=".jpg";}
        else if("data:image/png;base64".equals(header)){mime="image/png";ext=".png";}
        else if("data:image/webp;base64".equals(header)){mime="image/webp";ext=".webp";}
        else return "INVALID_IMAGE";
        byte[] bytes = Base64.decode(dataUrl.substring(comma+1),Base64.DEFAULT);
        if(bytes.length < 12 || bytes.length > 18000000) return "INVALID_IMAGE";
        android.graphics.BitmapFactory.Options options = new android.graphics.BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length,options);
        if(options.outWidth <= 0 || options.outHeight <= 0 || !mime.equals(options.outMimeType)) return "INVALID_IMAGE";
        String filename = "NOVA-AI-" + System.currentTimeMillis() + "-" + java.util.UUID.randomUUID().toString().substring(0,8) + ext;
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME,filename);
        values.put(MediaStore.Images.Media.MIME_TYPE,mime);
        if(Build.VERSION.SDK_INT >= 29){
          values.put(MediaStore.Images.Media.RELATIVE_PATH,Environment.DIRECTORY_PICTURES+"/NOVA AI");
          values.put(MediaStore.Images.Media.IS_PENDING,1);
        }
        uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,values);
        if(uri == null) return "SAVE_FAILED";
        try(OutputStream stream = resolver.openOutputStream(uri)){
          if(stream == null) throw new Exception("Cannot open image destination");
          stream.write(bytes);
        }
        if(Build.VERSION.SDK_INT >= 29){
          ContentValues ready = new ContentValues();
          ready.put(MediaStore.Images.Media.IS_PENDING,0);
          if(resolver.update(uri,ready,null,null)!=1) throw new Exception("Cannot publish image");
        }
        return "OK";
      }catch(Exception error){
        if(uri!=null)try{resolver.delete(uri,null,null);}catch(Exception ignored){}
        return "SAVE_FAILED";
      }
    }
    @JavascriptInterface public String getUkrainianVoices() {
      org.json.JSONArray result = new org.json.JSONArray();
      try {
        java.util.Set<android.speech.tts.Voice> voices = tts == null ? null : tts.getVoices();
        if(voices != null) for(android.speech.tts.Voice v : voices){
          if(!"uk".equals(v.getLocale().getLanguage())) continue;
          org.json.JSONObject item = new org.json.JSONObject();
          item.put("name",v.getName());item.put("voiceURI",v.getName());item.put("lang",v.getLocale().toLanguageTag());
          result.put(item);
        }
      }catch(Exception ignored){}
      return result.toString();
    }
    @JavascriptInterface public void speak(String text) { speakWithVoice(text,"",0.95f,1.0f); }
    @JavascriptInterface public void speakWithVoice(String text,String voiceName,float rate,float pitch) {
      runOnUiThread(() -> {
        if(tts == null){emit("speech-error","TTS unavailable");return;}
        activeSpeechId="nova-reply-"+(++speechSerial);
        final String utteranceId=activeSpeechId;
        tts.stop();
        if(voiceName != null && !voiceName.isEmpty()){
          android.speech.tts.Voice selected=null;
          java.util.Set<android.speech.tts.Voice> voices=tts.getVoices();
          if(voices!=null)for(android.speech.tts.Voice v:voices)if("uk".equals(v.getLocale().getLanguage())&&voiceName.equals(v.getName())){selected=v;break;}
          if(selected==null||tts.setVoice(selected)!=TextToSpeech.SUCCESS){emit("speech-error","Обраний український голос недоступний.");return;}
        }else{
          tts.setLanguage(new Locale("uk","UA"));
        }
        tts.setSpeechRate(Math.max(.82f,Math.min(.98f,rate)));
        tts.setPitch(Math.max(.86f,Math.min(1.08f,pitch)));
        tts.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener(){
          @Override public void onStart(String id){emitSpeech("speech-start","",id);}
          @Override public void onDone(String id){emitSpeech("speech-end","",id);}
          @Override public void onError(String id){emitSpeech("speech-error","Android TTS error",id);}
        });
        String spoken = text.replaceAll("\\s+", " ").trim();
        if (spoken.isEmpty()) { emit("speech-end",""); return; }
        int result = tts.speak(spoken,TextToSpeech.QUEUE_FLUSH,null,utteranceId);
        if(result == TextToSpeech.ERROR) emit("speech-error","Не вдалося запустити озвучення.");
      });
    }
    @JavascriptInterface public void stopSpeaking(){runOnUiThread(() -> {activeSpeechId="";if(tts!=null)tts.stop();});}
    @JavascriptInterface public void listen(){
      runOnUiThread(() -> {
        cancelled=false;
        if(ActivityCompat.checkSelfPermission(MainActivity.this,Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
          ActivityCompat.requestPermissions(MainActivity.this,new String[]{Manifest.permission.RECORD_AUDIO},121);
          emit("recognition-error","Дозволь доступ до мікрофона і натисни «Почати» ще раз.");
          return;
        }
        if(!SpeechRecognizer.isRecognitionAvailable(MainActivity.this)){
          emit("recognition-error","На Android немає служби розпізнавання голосу.");
          return;
        }
        if(recognizer!=null){recognizer.destroy();recognizer=null;}
        recognizer=SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
        recognizer.setRecognitionListener(new RecognitionListener(){
          @Override public void onReadyForSpeech(Bundle b){emit("recognition-start","");}
          @Override public void onBeginningOfSpeech(){}
          @Override public void onRmsChanged(float rms){}
          @Override public void onBufferReceived(byte[] b){}
          @Override public void onEndOfSpeech(){}
          @Override public void onError(int error){if(!cancelled)emit("recognition-error",String.valueOf(error));}
          @Override public void onResults(Bundle results){
            if(cancelled)return;
            ArrayList<String> words=results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            emit("recognition-result",words!=null&&!words.isEmpty()?words.get(0):"");
          }
          @Override public void onPartialResults(Bundle b){}
          @Override public void onEvent(int type,Bundle b){}
        });
        Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,"uk-UA");
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,false);
        recognizer.startListening(intent);
      });
    }
    @JavascriptInterface public void stopListening(){runOnUiThread(() -> {cancelled=true;if(recognizer!=null){recognizer.cancel();recognizer.destroy();recognizer=null;}});}
    @JavascriptInterface public String listApplications(){
      org.json.JSONArray apps=new org.json.JSONArray();
      try {
        if(getPackageManager().getLaunchIntentForPackage("com.android.chrome")!=null)apps.put(new org.json.JSONObject().put("id","chrome").put("label","Google Chrome"));
        if(getPackageManager().getLaunchIntentForPackage("com.google.android.youtube")!=null)apps.put(new org.json.JSONObject().put("id","youtube").put("label","YouTube"));
        if(getPackageManager().getLaunchIntentForPackage("com.google.android.apps.maps")!=null)apps.put(new org.json.JSONObject().put("id","maps").put("label","Google Maps"));
        apps.put(new org.json.JSONObject().put("id","settings").put("label","Налаштування"));
      } catch(Exception ignored) {} return apps.toString();
    }
    @JavascriptInterface public String openApplication(String id){return MainActivity.this.openApplication(id);}
  }
  @Override public void onDestroy(){if(recognizer!=null)recognizer.destroy();if(tts!=null){tts.stop();tts.shutdown();}super.onDestroy();}
}
