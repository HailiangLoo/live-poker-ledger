package local.tamsui.ledger;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.content.res.Configuration;
import android.view.View;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.AtomicFile;
import android.webkit.*;
import android.widget.FrameLayout;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;

public class MainActivity extends Activity {
    private WebView view;
    private FrameLayout frame;
    private AtomicFile book,usage,handPending,beforeRestore,beforeUpgrade,vault,exported;
    private File points;
    // Activity instances may outlive one another. Compare and commit under one process lock.
    private static final Object LEDGER_LOCK=new Object();
    // Restore points are named by the web layer: time, version, reason, record counts, size and checksum.
    private static final java.util.regex.Pattern POINT=java.util.regex.Pattern.compile("\\d{8}T\\d{6}-[0-9.]{1,12}-[uabc]-\\d{1,7}-\\d{1,7}-\\d{1,9}-[0-9a-f]{8}");
    private static final Object OUTSIDE_LOCK=new Object();
    private static final String OUTSIDE="Download/Live Poker Ledger/",OUTSIDE_NAME="Live-Poker-Ledger-";
    private String opened;
    private byte[] unreadable;
    private int buildNumber;
    private static final int OPEN=71, SAVE=72, SAVE_USAGE=73, SAVE_HAND=74, SAVE_PREVIOUS=75, SAVE_UPGRADE=76, LIMIT=12000000;
    private byte[] handPng;
    // The association's member page. Its login lives in this app's cookie store, in a page that
    // has no bridge to the ledger. Only the two read-only answers below ever leave that site.
    private static final String CLUB="https://in52.app",CLUB_PAGE=CLUB+"/ts",CLUB_FILE="club.json",CLUB_OWNER="club-owner";
    private static final Object CLUB_LOCK=new Object();
    private static final int CLUB_JOB=52;
    private volatile android.widget.LinearLayout clubPanel;
    private WebView clubView,clubSeatPage;
    private static final String HAND_ENDPOINT="https://ledger-hand.tailb8f99e.ts.net/hand";
    private static final String HOME="file:///android_asset/index.html";

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        book=new AtomicFile(new File(getFilesDir(),"ts-ledger.json"));
        beforeRestore=new AtomicFile(new File(getFilesDir(),"ts-ledger.before-restore.json"));
        beforeUpgrade=new AtomicFile(new File(getFilesDir(),"ts-ledger.before-upgrade"));
        try{buildNumber=getPackageManager().getPackageInfo(getPackageName(),0).versionCode;}
        catch(android.content.pm.PackageManager.NameNotFoundException e){throw new IllegalStateException(e);}
        points=new File(getFilesDir(),"restore-points");
        vault=new AtomicFile(new File(getFilesDir(),"vault.json"));
        exported=new AtomicFile(new File(getFilesDir(),"exported-at"));
        usage=new AtomicFile(new File(getFilesDir(),"usage.json"));
        handPending=new AtomicFile(new File(getFilesDir(),"hand-pending.json"));
        view=new WebView(this);
        frame=new FrameLayout(this);
        frame.addView(view,FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT);
        setAppearance(!nightMode());
        if(android.os.Build.VERSION.SDK_INT>=35) {
            // Keep fixed controls and dialogs inside the WebView's usable viewport.
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets i=insets.getInsets(android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
                return android.view.WindowInsets.CONSUMED;
            });
        }
        WebSettings settings=view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        view.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r) {
                // Never let a remote page load in the WebView that holds the ledger bridge.
                String url=r.getUrl().toString();
                if(r.isForMainFrame() && r.hasGesture() &&
                   ("https://github.com/HailiangLoo/live-poker-ledger/blob/main/format/ledger.md".equals(url) ||
                    "https://github.com/HailiangLoo/live-poker-ledger/issues".equals(url))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl())); }
                    catch(android.content.ActivityNotFoundException ignored) {
                        android.widget.Toast.makeText(MainActivity.this,url,android.widget.Toast.LENGTH_LONG).show();
                    }
                }
                return true;
            }
        });
        view.setWebChromeClient(new WebChromeClient());
        view.addJavascriptInterface(new Bridge(),"Ledger");
        setContentView(frame);
        view.loadUrl(HOME);
    }

    private boolean nightMode(){
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
    }
    private void setAppearance(boolean light){
        int color=light?Color.rgb(241,245,247):Color.rgb(11,16,21);
        frame.setBackgroundColor(color);
        view.setBackgroundColor(color);
        getWindow().setNavigationBarColor(color);
        getWindow().setStatusBarColor(color);
        View decor=getWindow().getDecorView();
        int flags=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int old=decor.getSystemUiVisibility();
        decor.setSystemUiVisibility(light?old|flags:old&~flags);
    }
    @Override public void onConfigurationChanged(Configuration config){
        super.onConfigurationChanged(config);
        if(view!=null)view.evaluateJavascript("window.ledgerThemeChanged?.()",null);
    }

    private String readData(AtomicFile file) {
        synchronized (file) {
            try {
                byte[] data=file.readFully();
                if(data.length==0)return "!";
                return StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(data)).toString();
            } catch(FileNotFoundException empty) {
                File base=file.getBaseFile();
                return base.exists()||new File(base+".bak").exists()||new File(base+".new").exists()?"!":"";
            }
            catch(IOException bad){return "!";}
        }
    }

    private byte[] original(AtomicFile file){
        try{return file.readFully();}catch(IOException e){return null;}
    }
    // The very first save was cut off: what there is can be exported, and a backup can take its place.
    // Only for the ledger. An unfinished copy of anything else is not a copy.
    private byte[] originalBook(){
        byte[] data=original(book);
        File base=book.getBaseFile(),next=new File(base+".new");
        if(data!=null||base.exists()||new File(base+".bak").exists()||!next.exists())return data;
        return original(new AtomicFile(next));
    }
    // One atomic record couples the target build to the exact pre-upgrade bytes.
    // A header alone records a new install or an explicitly discarded snapshot.
    private boolean snapshot(byte[] data){
        byte[] old=original(beforeUpgrade);
        if(old!=null){
            if(old.length<4)return false;
            if(java.nio.ByteBuffer.wrap(old).getInt()>=buildNumber)return true;
        }else if(beforeUpgrade.getBaseFile().exists()||new File(beforeUpgrade.getBaseFile()+".bak").exists())return false;
        return writeBytes(beforeUpgrade,java.nio.ByteBuffer.allocate(4+data.length).putInt(buildNumber).put(data).array());
    }
    private boolean writeData(AtomicFile file,String s){
        byte[] bytes=s.getBytes(StandardCharsets.UTF_8);
        return bytes.length<=LIMIT && writeBytes(file,bytes);
    }
    private boolean writeBytes(AtomicFile file,byte[] bytes){
            synchronized(file) {
                FileOutputStream stream=null;
                try{
                    stream=file.startWrite();
                    stream.write(bytes);
                    file.finishWrite(stream);
                    return java.util.Arrays.equals(bytes,file.readFully());
                }catch(IOException e){if(stream!=null)file.failWrite(stream);return false;}
            }
    }

    public class Bridge {
        @JavascriptInterface public boolean isNightMode(){return nightMode();}
        @JavascriptInterface public void applyAppearance(boolean light){
            runOnUiThread(()->setAppearance(light));
        }
        @JavascriptInterface public String openBook(){
            synchronized(LEDGER_LOCK){
                opened=readData(book);
                unreadable="!".equals(opened)?originalBook():null;
                return opened;
            }
        }
        @JavascriptInterface public boolean canRecoverRaw(){
            synchronized(LEDGER_LOCK){return unreadable!=null;}
        }
        // Read-only queries (including exports) must not clear stale-write protection.
        @JavascriptInterface public String load(){
            synchronized(LEDGER_LOCK){return readData(book);}
        }
        @JavascriptInterface public String saveChecked(String next,boolean replace){
            synchronized(LEDGER_LOCK){
                if(opened==null||next==null||next.isEmpty()||next.getBytes(StandardCharsets.UTF_8).length>LIMIT)return "failed";
                if("!".equals(opened)&&(!replace||unreadable==null))return "failed";
                if(!opened.equals(readData(book)))return "stale";
                if(unreadable!=null&&!java.util.Arrays.equals(unreadable,originalBook()))return "stale";
                byte[] prior=unreadable!=null?unreadable:opened.getBytes(StandardCharsets.UTF_8);
                if(!snapshot(prior))return "upgrade";
                if(replace&&!opened.isEmpty()&&!writeBytes(beforeRestore,prior))return "backup";
                if(!writeData(book,next))return "failed";
                opened=next;unreadable=null;
                return "ok";
            }
        }
        @JavascriptInterface public boolean hasPrevious(){
            synchronized(LEDGER_LOCK){return beforeRestore.getBaseFile().exists()||new File(beforeRestore.getBaseFile()+".bak").exists();}
        }
        @JavascriptInterface public boolean hasUpgrade(){
            synchronized(LEDGER_LOCK){
                byte[] data=original(beforeUpgrade);
                return data!=null&&data.length>4;
            }
        }
        @JavascriptInterface public boolean deleteUpgrade(){
            synchronized(LEDGER_LOCK){
                byte[] data=original(beforeUpgrade);
                return data!=null&&data.length>=4&&opened!=null&&opened.equals(readData(book))
                    &&writeBytes(beforeUpgrade,java.util.Arrays.copyOf(data,4));
            }
        }
        @JavascriptInterface public void exportUpgrade(String filename){
            runOnUiThread(()->pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE,filename),SAVE_UPGRADE));
        }
        @JavascriptInterface public void exportPrevious(String filename){
            runOnUiThread(()->pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE,filename),SAVE_PREVIOUS));
        }
        @JavascriptInterface public boolean deletePrevious(){
            synchronized(LEDGER_LOCK){
                if(opened==null||!opened.equals(readData(book)))return false;
                beforeRestore.delete();
                return "".equals(readData(beforeRestore));
            }
        }
        // Restore points sit in their own folder. No method here touches the ledger file.
        @JavascriptInterface public String listPoints(){
            synchronized(LEDGER_LOCK){
                String[] all=points.list();
                StringBuilder out=new StringBuilder();
                if(all!=null){
                    java.util.Arrays.sort(all);
                    for(String n:all)if(POINT.matcher(n).matches())out.append(n).append('\n');
                }
                return out.toString();
            }
        }
        // Copies exactly what is stored, and only while this window holds the same ledger.
        @JavascriptInterface public boolean savePoint(String name){
            synchronized(LEDGER_LOCK){
                if(name==null||!POINT.matcher(name).matches()||opened==null||opened.isEmpty()||"!".equals(opened)||!opened.equals(readData(book)))return false;
                if(!points.isDirectory()&&!points.mkdirs())return false;
                // Leave room for the ledger itself on a nearly full phone.
                if(points.getUsableSpace()<LIMIT*4L)return false;
                return writeData(new AtomicFile(new File(points,name)),opened);
            }
        }
        @JavascriptInterface public String readPoint(String name){
            synchronized(LEDGER_LOCK){
                if(name==null||!POINT.matcher(name).matches())return "";
                String s=readData(new AtomicFile(new File(points,name)));
                return "!".equals(s)?"":s;
            }
        }
        // The last three points cannot be removed, whatever the web layer asks for.
        @JavascriptInterface public boolean deletePoint(String name){
            synchronized(LEDGER_LOCK){
                if(name==null||!POINT.matcher(name).matches()||listPoints().split("\n").length<=3)return false;
                AtomicFile file=new AtomicFile(new File(points,name));
                file.delete();
                return !file.getBaseFile().exists();
            }
        }
        // The same points are copied to Download/Live Poker Ledger, where they stay after an uninstall.
        // Android 10 and later let an app add files there without a permission and show it only its own.
        // A copy starts from a stored point, so nothing here can touch the ledger. Finished copies are only
        // ever added: the app has no way to replace or remove one.
        @JavascriptInterface public String listOutside(){
            try{
                StringBuilder out=new StringBuilder();
                for(String n:outside().keySet())out.append(n).append('\n');
                return out.toString();
            }catch(Exception e){return "!";}
        }
        @JavascriptInterface public boolean copyOut(String name){
            if(name==null||!POINT.matcher(name).matches()||android.os.Build.VERSION.SDK_INT<29)return false;
            final byte[] data;
            synchronized(LEDGER_LOCK){data=original(new AtomicFile(new File(points,name)));}
            // Copies add up, so stop well before they could crowd out the ledger itself.
            if(data==null||data.length==0||points.getUsableSpace()<LIMIT*4L)return false;
            new Thread(()->{
                boolean ok=false;
                synchronized(OUTSIDE_LOCK){
                    try{ok=outside().containsKey(name)||putOutside(name,data);}catch(Exception e){ok=false;}
                }
                tell("window.copiedOut && window.copiedOut("+ok+")");
            }).start();
            return true;
        }
        private java.util.TreeMap<String,Uri> outside() throws IOException {
            if(android.os.Build.VERSION.SDK_INT<29)throw new IOException();
            java.util.TreeMap<String,Uri> found=new java.util.TreeMap<>();
            try(Cursor c=getContentResolver().query(MediaStore.Downloads.EXTERNAL_CONTENT_URI,new String[]{"_id","_display_name"},
                    "is_pending=0 AND relative_path=?",new String[]{OUTSIDE},null)){
                if(c==null)throw new IOException();
                while(c.moveToNext()){
                    String n=c.getString(1);
                    if(n==null||!n.startsWith(OUTSIDE_NAME)||!n.endsWith(".json")||n.length()<OUTSIDE_NAME.length()+5)continue;
                    n=n.substring(OUTSIDE_NAME.length(),n.length()-5);
                    if(POINT.matcher(n).matches())found.put(n,ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI,c.getLong(0)));
                }
            }
            return found;
        }
        // Stays hidden until every byte reads back. Anything incomplete is removed again.
        private boolean putOutside(String name,byte[] data) throws IOException {
            ContentResolver store=getContentResolver();
            ContentValues row=new ContentValues();
            row.put("_display_name",OUTSIDE_NAME+name+".json");
            row.put("mime_type","application/json");
            row.put("relative_path",OUTSIDE);
            row.put("is_pending",1);
            Uri at=store.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,row);
            if(at==null)return false;
            boolean ok=false;
            try{
                try(OutputStream out=store.openOutputStream(at,"w")){
                    if(out==null)return false;
                    out.write(data);
                }
                ByteArrayOutputStream back=new ByteArrayOutputStream(data.length);
                try(InputStream in=store.openInputStream(at)){
                    if(in==null)return false;
                    byte[] block=new byte[8192];int n;
                    while((n=in.read(block))!=-1)back.write(block,0,n);
                }
                if(!java.util.Arrays.equals(data,back.toByteArray()))return false;
                row.clear();
                row.put("is_pending",0);
                store.update(at,row,null,null);
                ok=outside().containsKey(name);
                return ok;
            }finally{if(!ok)store.delete(at,null,null);}
        }
        // When the last ledger export was written. The page may not be running to hear about it.
        @JavascriptInterface public String exportedAt(){String s=readData(exported);return "!".equals(s)?"":s;}
        @JavascriptInterface public String loadVault(){String s=readData(vault);return "!".equals(s)?"":s;}
        @JavascriptInterface public boolean saveVault(String s){return s!=null&&s.length()<4096&&writeData(vault,s);}
        // Keep network loads disabled in the file WebView. Only a user-submitted
        // hand can use this fixed API endpoint, with no cookies or redirects.
        @JavascriptInterface public void describeHand(int id,String body){
            new Thread(()->sendHand(id,body)).start();
        }
        @JavascriptInterface public String loadPendingHand(){return readData(handPending);}
        @JavascriptInterface public boolean savePendingHand(String value){
            if(value.length()>262144)return false;
            if(!value.isEmpty())return writeData(handPending,value);
            synchronized(handPending){handPending.delete();return !handPending.getBaseFile().exists();}
        }
        @JavascriptInterface public String loadUsage(){return readData(usage);}
        @JavascriptInterface public boolean saveUsage(String s){
            if(!s.isEmpty())return writeData(usage,s);
            synchronized(usage){usage.delete();return !usage.getBaseFile().exists();}
        }
        @JavascriptInterface public void exportUsage(String filename){
            runOnUiThread(()->pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE,filename),SAVE_USAGE));
        }
        @JavascriptInterface public void clubOpen(String back){runOnUiThread(()->openClub(back));}
        @JavascriptInterface public boolean clubReady(){return clubCookie()!=null;}
        @JavascriptInterface public String clubAnswer(){
            synchronized(CLUB_LOCK){String s=readData(new AtomicFile(new File(getFilesDir(),CLUB_FILE)));return "!".equals(s)?"":s;}
        }
        @JavascriptInterface public void clubSync(){
            new Thread(()->{
                String status=clubRead(getApplicationContext());
                if("on".equals(status))clubSchedule();
                tell("window.clubSynced && window.clubSynced("+JSONObject.quote(status)+")");
            }).start();
        }
        @JavascriptInterface public void clubHall(){
            new Thread(()->{
                String all=clubState(getApplicationContext());
                tell("window.clubHall && window.clubHall("+JSONObject.quote(all)+")");
            }).start();
        }
        @JavascriptInterface public void clubWho(String id){
            new Thread(()->{
                String all=clubPeople(getApplicationContext(),id);
                tell("window.clubNames && window.clubNames("+JSONObject.quote(id)+","+JSONObject.quote(all)+")");
            }).start();
        }
        @JavascriptInterface public void clubImage(String id){
            new Thread(()->{
                String src=clubPicture(getApplicationContext(),id);
                tell("window.clubPicture && window.clubPicture("+JSONObject.quote(id)+","+JSONObject.quote(src)+")");
            }).start();
        }
        // A link on the notice board opens in the browser or its own app, never in this one.
        @JavascriptInterface public void clubLink(String url){
            if(!clubLinkSafe(url))return;
            runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,android.net.Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));}
                catch(android.content.ActivityNotFoundException ignored){
                    android.widget.Toast.makeText(MainActivity.this,url,android.widget.Toast.LENGTH_LONG).show();
                }
            });
        }
        // Only after the owner taps the button on that session.
        @JavascriptInterface public void clubBook(String id,boolean on){
            runOnUiThread(()->{if(clubSeatPage==null)clubSeat(id,on);});
        }
        @JavascriptInterface public void clubForget(){
            runOnUiThread(()->{
                getSystemService(android.app.job.JobScheduler.class).cancel(CLUB_JOB);
                // Its page may have kept something of its own, so that goes as well. The ledger is not stored there.
                WebStorage.getInstance().deleteOrigin(CLUB);
                CookieManager.getInstance().removeAllCookies(done->{
                    CookieManager.getInstance().flush();
                    synchronized(CLUB_LOCK){new AtomicFile(new File(getFilesDir(),CLUB_FILE)).delete();}
                    tell("window.clubSynced && window.clubSynced('none')");
                });
            });
        }
        // The owner decided to record the member who is signed in now.
        @JavascriptInterface public void clubOwn(){
            new Thread(()->{
                synchronized(CLUB_LOCK){new AtomicFile(new File(getFilesDir(),CLUB_OWNER)).delete();}
                String status=clubRead(getApplicationContext());
                tell("window.clubSynced && window.clubSynced('"+status+"')");
            }).start();
        }
        @JavascriptInterface public void importFile(){
            runOnUiThread(()->pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"),OPEN));
        }
        @JavascriptInterface public void exportFile(String filename){
            runOnUiThread(()->pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE,filename),SAVE));
        }
        @JavascriptInterface public void saveHandImage(String data){
            if(data==null||data.length()>LIMIT)return;
            final byte[] png;
            try{png=android.util.Base64.decode(data,android.util.Base64.DEFAULT);}
            catch(IllegalArgumentException ex){return;}
            if(png.length<8||png[0]!=(byte)137||png[1]!='P'||png[2]!='N'||png[3]!='G')return;
            runOnUiThread(()->{
                if(handPng!=null)return;
                handPng=png;
                pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("image/png")
                        .putExtra(Intent.EXTRA_TITLE,"hand.png"),SAVE_HAND);
            });
        }
    }
    private void pick(Intent intent,int code){
        try{startActivityForResult(intent.addCategory(Intent.CATEGORY_OPENABLE),code);}
        catch(Exception ex){if(code==SAVE_HAND)handPng=null;message("无法打开系统文件选择器");}
    }
    private void sendHand(int id,String body){
        HttpsURLConnection c=null;
        int status=0;
        String result="";
        try {
            if(body.getBytes(StandardCharsets.UTF_8).length>65536)throw new IOException();
            URL endpoint=new URL(HAND_ENDPOINT);
            c=(HttpsURLConnection)endpoint.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(12000);
            c.setReadTimeout(12000);
            c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type","application/json");
            c.setDoOutput(true);
            try(OutputStream out=c.getOutputStream()){out.write(body.getBytes(StandardCharsets.UTF_8));}
            status=c.getResponseCode();
            if(status==200||status==202||status==503)try(InputStream in=status==503?c.getErrorStream():c.getInputStream();ByteArrayOutputStream buf=new ByteArrayOutputStream()){
                if(in==null)throw new IOException();
                byte[] chunk=new byte[4096];int n;
                while((n=in.read(chunk))!=-1){
                    if(buf.size()+n>524288)throw new IOException();
                    buf.write(chunk,0,n);
                }
                result=buf.toString("UTF-8");
            }
        }catch(Exception ignored){status=0;}
        finally{if(c!=null)c.disconnect();}
        String callback="window.handAnswer && window.handAnswer("+id+","+status+","+JSONObject.quote(result)+")";
        runOnUiThread(()->{if(!isDestroyed())view.evaluateJavascript(callback,null);});
    }
    private static boolean clubAddress(String url){
        return url!=null&&(url.equals(CLUB_PAGE)||url.startsWith(CLUB_PAGE+"?")||url.startsWith(CLUB_PAGE+"#"));
    }
    private static String clubCookie(){
        String s=CookieManager.getInstance().getCookie(CLUB_PAGE);
        return s==null||s.trim().isEmpty()?null:s;
    }
    private void openClub(String back){
        if(clubPanel!=null)return;
        clubPanel=new android.widget.LinearLayout(this);
        clubPanel.setOrientation(android.widget.LinearLayout.VERTICAL);
        clubPanel.setBackgroundColor(Color.rgb(11,16,21));
        clubPanel.setClickable(true);
        android.widget.TextView bar=new android.widget.TextView(this);
        int pad=Math.round(16*getResources().getDisplayMetrics().density);
        bar.setText("‹  "+back);bar.setTextSize(16);bar.setTextColor(Color.rgb(110,231,183));bar.setPadding(pad,pad,pad,pad);
        bar.setOnClickListener(v->closeClub());
        clubView=new WebView(this);
        WebSettings settings=clubView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        clubView.setBackgroundColor(Color.rgb(11,16,21));
        clubView.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                return r.isForMainFrame()&&!clubAddress(r.getUrl().toString());
            }
            // Losing this page must not take the ledger down with it.
            @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail detail){closeClub();return true;}
        });
        clubPanel.addView(bar,new android.widget.LinearLayout.LayoutParams(-1,-2));
        clubPanel.addView(clubView,new android.widget.LinearLayout.LayoutParams(-1,0,1));
        frame.addView(clubPanel,FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT);
        clubView.loadUrl(CLUB_PAGE);
        clubWait(clubPanel);
    }
    // Someone who came to sign in returns to the ledger as soon as the desk has confirmed.
    // Someone who was signed in already is only looking, so the page stays.
    private void clubWait(android.widget.LinearLayout panel){
        new Thread(()->{
            boolean known=new File(getFilesDir(),CLUB_FILE).exists();
            String first=clubRead(getApplicationContext());
            // Without a connection, only somebody who has never signed in is still waited for.
            if("on".equals(first)||"offline".equals(first)&&known)return;
            for(int i=0;i<300&&clubPanel==panel&&!isDestroyed();i++){
                try{Thread.sleep(3000);}catch(InterruptedException e){return;}
                if(clubPanel==panel&&"on".equals(clubRead(getApplicationContext()))){
                    runOnUiThread(()->{if(clubPanel==panel)closeClub();});
                    return;
                }
            }
        }).start();
    }
    private void closeClub(){
        if(clubPanel==null)return;
        CookieManager.getInstance().flush();
        frame.removeView(clubPanel);
        clubView.destroy();
        clubPanel=null;clubView=null;
        tell("window.clubClosed && window.clubClosed()");
    }
    private static String clubGet(String path,String agent) throws IOException {
        return clubCall(path,agent,true);
    }
    // What is on at the club is public, so that request carries no sign-in.
    private static String clubCall(String path,String agent,boolean signed) throws IOException {
        return new String(clubBytes(path,agent,signed),StandardCharsets.UTF_8);
    }
    private static byte[] clubBytes(String path,String agent,boolean signed) throws IOException {
        HttpsURLConnection c=(HttpsURLConnection)new URL(CLUB+path).openConnection();
        try{
            String cookie=signed?clubCookie():null;
            if(signed&&cookie==null)throw new IOException();
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(10000);
            c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("User-Agent",agent);
            if(signed)c.setRequestProperty("Cookie",cookie);
            if(c.getResponseCode()!=200)throw new IOException();
            // The site may renew its login with any answer.
            java.util.List<String> renewed=c.getHeaderFields().get("Set-Cookie");
            if(renewed==null)renewed=c.getHeaderFields().get("set-cookie");
            if(signed&&renewed!=null)for(String s:renewed)CookieManager.getInstance().setCookie(CLUB_PAGE,s);
            try(InputStream in=c.getInputStream();ByteArrayOutputStream buf=new ByteArrayOutputStream()){
                byte[] chunk=new byte[8192];int n;
                while((n=in.read(chunk))!=-1){
                    if(buf.size()+n>2000000)throw new IOException();
                    buf.write(chunk,0,n);
                }
                return buf.toByteArray();
            }
        }finally{c.disconnect();}
    }
    // on: signed in, and the answers were kept. wait: the desk has not confirmed yet. none: signed out. offline: try later.
    private static String clubRead(android.content.Context context){
        synchronized(CLUB_LOCK){
            if(clubCookie()==null)return "none";
            try{
                String agent=WebSettings.getDefaultUserAgent(context);
                JSONObject mine=new JSONObject(clubGet("/api/ts/mine",agent));
                String status=mine.optString("s");
                if(!"on".equals(status))return "wait".equals(status)?"wait":"none".equals(status)?"none":"offline";
                JSONObject rec=new JSONObject(clubGet("/api/ts/rec",agent));
                boolean other=clubOther(context,mine.isNull("m")?"":mine.optString("m"));
                // Sessions only, field by field. The member number, name, push key and anything the site adds later are not kept.
                String all=new JSONObject().put("at",System.currentTimeMillis()).put("mine",clubMine(mine)).put("rec",clubRec(rec)).put("other",other).toString();
                AtomicFile file=new AtomicFile(new File(context.getFilesDir(),CLUB_FILE));
                FileOutputStream out=file.startWrite();
                try{out.write(all.getBytes(StandardCharsets.UTF_8));file.finishWrite(out);}
                catch(IOException e){file.failWrite(out);throw e;}
                CookieManager.getInstance().flush(); // The sign-in must survive the app being closed.
                return "on";
            }catch(Exception e){return "offline";}
        }
    }
    private static JSONObject clubPick(JSONObject from,String... keys) throws org.json.JSONException {
        JSONObject out=new JSONObject();
        for(String k:keys){Object v=from.opt(k);if(v!=null&&!(v instanceof JSONObject)&&!(v instanceof org.json.JSONArray))out.put(k,v);}
        return out;
    }
    // A list keeps its length, so a shape that is not understood is still noticed.
    private static org.json.JSONArray clubList(org.json.JSONArray from,String... keys) throws org.json.JSONException {
        org.json.JSONArray out=new org.json.JSONArray();
        for(int i=0;i<from.length();i++){
            JSONObject row=from.optJSONObject(i);
            if(row==null){out.put(JSONObject.NULL);continue;}
            JSONObject kept=clubPick(row,keys),res=row.optJSONObject("res");
            if(res!=null)kept.put("res",clubPick(res,"r","np","n","c","s","p"));
            out.put(kept);
        }
        return out;
    }
    private static JSONObject clubMine(JSONObject mine) throws org.json.JSONException {
        JSONObject out=clubPick(mine,"s"),bk=mine.optJSONObject("bk");
        if(mine.optJSONArray("games")!=null)out.put("games",clubList(mine.optJSONArray("games"),"sid","name","n","seat","at","t"));
        if(mine.optJSONArray("log")!=null)out.put("log",clubList(mine.optJSONArray("log"),"at","t","b","k"));
        if(bk!=null){
            JSONObject seats=new JSONObject();
            for(java.util.Iterator<String> i=bk.keys();i.hasNext();){String id=i.next();JSONObject b=bk.optJSONObject(id);if(b!=null)seats.put(id,clubPick(b,"no","w","in"));}
            out.put("bk",seats);
        }
        return out;
    }
    private static JSONObject clubRec(JSONObject rec) throws org.json.JSONException {
        JSONObject out=clubPick(rec,"money");
        org.json.JSONArray rows=rec.optJSONArray("rows");
        if(rows==null)return out;
        org.json.JSONArray kept=new org.json.JSONArray();
        for(int i=0;i<rows.length();i++){
            org.json.JSONArray row=rows.optJSONArray(i),cells=new org.json.JSONArray();
            if(row==null){kept.put(JSONObject.NULL);continue;}
            for(int n=0;n<row.length()&&n<10;n++){Object v=row.get(n);cells.put(v instanceof JSONObject||v instanceof org.json.JSONArray?JSONObject.NULL:v);}
            kept.put(cells);
        }
        return out.put("rows",kept);
    }
    // Whether another member is signed in than the one whose sessions are recorded. Only a scrambled
    // mark of the first one is kept, in its own file. It is never part of the ledger or a backup.
    private static boolean clubOther(android.content.Context context,String number) throws Exception {
        if(number==null||number.isEmpty())return false;
        AtomicFile file=new AtomicFile(new File(context.getFilesDir(),CLUB_OWNER));
        String[] kept={};
        try{kept=new String(file.readFully(),StandardCharsets.UTF_8).split(" ");}catch(IOException e){}
        boolean first=kept.length!=2||kept[0].length()!=32||kept[1].length()!=64;
        byte[] bytes=new byte[16];
        new java.security.SecureRandom().nextBytes(bytes);
        String salt=first?clubHex(bytes):kept[0];
        String mark=clubHex(java.security.MessageDigest.getInstance("SHA-256").digest((salt+":"+number).getBytes(StandardCharsets.UTF_8)));
        if(!first)return !mark.equals(kept[1]);
        FileOutputStream out=file.startWrite();
        try{out.write((salt+" "+mark).getBytes(StandardCharsets.UTF_8));file.finishWrite(out);}
        catch(IOException e){file.failWrite(out);throw e;}
        return false;
    }
    private static String clubHex(byte[] bytes){
        StringBuilder out=new StringBuilder();
        for(byte b:bytes)out.append(String.format("%02x",b));
        return out.toString();
    }
    private static String clubState(android.content.Context context){
        try{
            JSONObject all=new JSONObject(clubCall("/api/ts/state",WebSettings.getDefaultUserAgent(context),false)),out=new JSONObject();
            for(String k:new String[]{"now","clocks","plan","board"}){Object v=all.opt(k);if(v!=null)out.put(k,v);}
            return out.toString();
        }catch(Exception e){return "";}
    }
    // Who has booked one session, as the association shows it to its members. Passed on, never kept.
    private static String clubPeople(android.content.Context context,String id){
        if(id==null||!id.matches("[A-Za-z0-9_-]{1,40}"))return "";
        try{
            Object who=new JSONObject(clubCall("/api/ts/who?id="+id,WebSettings.getDefaultUserAgent(context),true)).opt("who");
            return who==null?"":new JSONObject().put("who",who).toString();
        }catch(Exception e){return "";}
    }
    // A picture on the public notice board. Anything that is not really an image is dropped.
    private static String clubPicture(android.content.Context context,String id){
        if(id==null||!id.matches("[A-Za-z0-9_-]{1,64}"))return "";
        try{
            byte[] b=clubBytes("/api/ts/img?v="+id,WebSettings.getDefaultUserAgent(context),false);
            String head=new String(b,0,Math.min(b.length,12),StandardCharsets.ISO_8859_1);
            String type=head.startsWith("\u0089PNG\r\n")?"png":head.startsWith("\u00ff\u00d8\u00ff")?"jpeg":head.startsWith("GIF8")?"gif":head.startsWith("RIFF")&&head.endsWith("WEBP")?"webp":"";
            return type.isEmpty()?"":"data:image/"+type+";base64,"+android.util.Base64.encodeToString(b,android.util.Base64.NO_WRAP);
        }catch(Exception e){return "";}
    }
    private static boolean clubLinkSafe(String url){
        return url!=null&&url.length()<=300&&url.matches("https://[a-z0-9-]+(\\.[a-z0-9-]+)+(/[^\\s\"'<>\\\\]*)?");
    }
    // The association accepts a booking only from its own page. So its page sends it, in a view that
    // is not shown, and only the outcome comes back. Empty means that no answer came.
    // A yes is a plain 200 with my bookings in it. The club sends no "ok", so none may be expected.
    private static String clubSeatScript(String id,boolean on){
        return "(()=>{window.__seat='';fetch('/api/ts/book',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:'"+id+"',on:"+on+"})})"
            +".then(async r=>{let j=null;try{j=await r.json()}catch{}const e=j&&j.error,bk=j&&typeof j.bk==='object'&&j.bk||undefined;"
            +"if(!e&&(r.status>=500||r.ok&&!bk&&!(j&&typeof j.ok==='boolean')))throw 0;"
            +"window.__seat=JSON.stringify({ok:r.ok&&j.ok!==false&&!e,error:String(e||(r.ok?'':r.status)),bk})})"
            +".catch(()=>{window.__seat='-'})})()";
    }
    private void clubSeat(String id,boolean on){
        if(id==null||!id.matches("[A-Za-z0-9_-]{1,40}")||clubCookie()==null){clubSeated(null,"");return;}
        final WebView page=new WebView(this);
        WebSettings settings=page.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        clubSeatPage=page;
        page.setWebViewClient(new WebViewClient(){
            private boolean sent;
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                return r.isForMainFrame()&&!clubAddress(r.getUrl().toString());
            }
            // One tap is one request, however often the page reports that it is ready.
            @Override public void onPageFinished(WebView w,String url){
                if(sent||clubSeatPage!=page||!clubAddress(url))return;
                sent=true;
                page.evaluateJavascript(clubSeatScript(id,on),null);
                clubSeatWait(page);
            }
            @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail detail){clubSeated(page,"");return true;}
        });
        page.loadUrl(CLUB_PAGE);
        view.postDelayed(()->clubSeated(page,""),20000);
    }
    private void clubSeatWait(WebView page){
        if(clubSeatPage!=page)return;
        page.evaluateJavascript("window.__seat||''",value->{
            String answer="";
            try{answer=new org.json.JSONArray("["+value+"]").getString(0);}catch(Exception e){}
            if(answer.isEmpty())view.postDelayed(()->clubSeatWait(page),200);
            else clubSeated(page,"-".equals(answer)?"":answer);
        });
    }
    private void clubSeated(WebView page,String answer){
        if(clubSeatPage!=page)return;
        clubSeatPage=null;
        CookieManager.getInstance().flush();
        if(page!=null)page.destroy();
        tell("window.clubBooked && window.clubBooked("+JSONObject.quote(answer)+")");
    }
    // Reading in the background is a convenience. If the phone refuses it, opening the app still reads.
    private void clubSchedule(){
        try{
            android.app.job.JobScheduler jobs=getSystemService(android.app.job.JobScheduler.class);
            if(jobs.getPendingJob(CLUB_JOB)==null)jobs.schedule(new android.app.job.JobInfo.Builder(CLUB_JOB,
                new android.content.ComponentName(this,ClubJob.class)).setRequiredNetworkType(android.app.job.JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15*60000L).build());
        }catch(RuntimeException e){}
    }
    // Keeps the latest answers ready while the app is closed. It never opens or writes the ledger.
    public static class ClubJob extends android.app.job.JobService {
        @Override public boolean onStartJob(android.app.job.JobParameters p){
            new Thread(()->{clubRead(getApplicationContext());jobFinished(p,false);}).start();
            return true;
        }
        @Override public boolean onStopJob(android.app.job.JobParameters p){return false;}
    }
    private void message(String s){
        runOnUiThread(()->view.evaluateJavascript(
            "window.notifyLedger && window.notifyLedger("+JSONObject.quote(s)+")",null));
    }
    private void tell(String script){
        runOnUiThread(()->{if(!isDestroyed())view.evaluateJavascript(script,null);});
    }

    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        final byte[] png=code==SAVE_HAND?handPng:null;
        if(code==SAVE_HAND)handPng=null;
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        new Thread(()->{
            try{
                if(code==OPEN){
                    try(InputStream in=getContentResolver().openInputStream(data.getData());
                        ByteArrayOutputStream buf=new ByteArrayOutputStream()){
                        byte[] block=new byte[8192];int n;
                        while((n=in.read(block))!=-1){
                            if(buf.size()+n>LIMIT)throw new IOException();
                            buf.write(block,0,n);
                        }
                        String src=JSONObject.quote(StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(buf.toByteArray())).toString());
                        runOnUiThread(()->view.evaluateJavascript("window.receiveLedger("+src+")",null));
                    }
                }else if(code==SAVE_HAND){
                    if(png==null)throw new IOException();
                    try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
                        out.write(png);
                    }
                }else if(code==SAVE||code==SAVE_USAGE||code==SAVE_PREVIOUS||code==SAVE_UPGRADE){
                    byte[] dataBytes;
                    synchronized(LEDGER_LOCK){
                        dataBytes=code==SAVE?originalBook():original(code==SAVE_PREVIOUS?beforeRestore:code==SAVE_UPGRADE?beforeUpgrade:usage);
                        if(dataBytes==null)throw new IOException();
                        if(code==SAVE_UPGRADE){
                            if(dataBytes.length<=4)throw new IOException();
                            dataBytes=java.util.Arrays.copyOfRange(dataBytes,4,dataBytes.length);
                        }
                        if(code==SAVE&&dataBytes.length==0&&(unreadable==null||unreadable.length!=0))throw new IOException();
                    }
                    try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
                        out.write(dataBytes);
                    }
                    if(code==SAVE)writeData(exported,Long.toString(System.currentTimeMillis()));
                    message(code==SAVE_USAGE?"已导出使用分析":"已导出本机备份");
                }
            }catch(Exception ex){message("文件读写失败，请检查空间和文件大小");}
        }).start();
    }
    @Override protected void onPause(){
        view.evaluateJavascript("window.flushLedgerDraft?.();window.usageFocus && window.usageFocus(false)",null);
        super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();
        view.evaluateJavascript("window.usageFocus && window.usageFocus(true)",null);
        view.evaluateJavascript("window.resumeHand && window.resumeHand()",null);
        view.evaluateJavascript("window.clubResume && window.clubResume()",null);
    }
    @Override public void onBackPressed(){
        if(clubPanel!=null){if(clubView.canGoBack())clubView.goBack();else closeClub();return;}
        view.evaluateJavascript("window.ledgerBack && window.ledgerBack()",r->{if(!"true".equals(r))moveTaskToBack(true);});
    }
}
