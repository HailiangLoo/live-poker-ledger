package local.tamsui.ledger;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.view.View;
import android.graphics.Color;
import android.os.Bundle;
import android.util.AtomicFile;
import android.webkit.*;
import android.widget.FrameLayout;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private WebView view;
    private FrameLayout frame;
    private AtomicFile book,usage;
    private static final int OPEN=71, SAVE=72, SAVE_USAGE=73, LIMIT=12000000;
    private static final String HOME="file:///android_asset/index.html";

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        book=new AtomicFile(new File(getFilesDir(),"ts-ledger.json"));
        usage=new AtomicFile(new File(getFilesDir(),"usage.json"));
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
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r) {return true;}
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
                return new String(file.readFully(),StandardCharsets.UTF_8);
            } catch(FileNotFoundException empty) {return file.getBaseFile().exists()?"!":"";}
            catch(IOException bad){return "!";}
        }
    }

    private boolean writeData(AtomicFile file,String s){
            synchronized(file) {
                FileOutputStream stream=null;
                try{
                    byte[] bytes=s.getBytes(StandardCharsets.UTF_8);
                    if(bytes.length>LIMIT)return false;
                    stream=file.startWrite();
                    stream.write(bytes);
                    file.finishWrite(stream);
                    return true;
                }catch(IOException e){if(stream!=null)file.failWrite(stream);return false;}
            }
    }

    public class Bridge {
        @JavascriptInterface public boolean isNightMode(){return nightMode();}
        @JavascriptInterface public void applyAppearance(boolean light){
            runOnUiThread(()->setAppearance(light));
        }
        @JavascriptInterface public String load(){return readData(book);}
        @JavascriptInterface public boolean save(String s){return writeData(book,s);}
        @JavascriptInterface public String loadUsage(){return readData(usage);}
        @JavascriptInterface public boolean saveUsage(String s){
            if(!s.isEmpty())return writeData(usage,s);
            synchronized(usage){usage.delete();return !usage.getBaseFile().exists();}
        }
        @JavascriptInterface public void exportUsage(String filename){
            runOnUiThread(()->pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE,filename),SAVE_USAGE));
        }
        @JavascriptInterface public void importFile(){
            runOnUiThread(()->pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"),OPEN));
        }
        @JavascriptInterface public void exportFile(String filename){
            runOnUiThread(()->pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE,filename),SAVE));
        }
    }
    private void pick(Intent intent,int code){
        try{startActivityForResult(intent.addCategory(Intent.CATEGORY_OPENABLE),code);}
        catch(Exception ex){message("无法打开系统文件选择器");}
    }
    private void message(String s){
        runOnUiThread(()->view.evaluateJavascript(
            "window.notifyLedger && window.notifyLedger("+JSONObject.quote(s)+")",null));
    }

    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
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
                        String src=JSONObject.quote(buf.toString("UTF-8"));
                        runOnUiThread(()->view.evaluateJavascript("window.receiveLedger("+src+")",null));
                    }
                }else if(code==SAVE||code==SAVE_USAGE){
                    String s=readData(code==SAVE?book:usage);
                    if(s.equals("!")||(code==SAVE_USAGE&&s.isEmpty()))throw new IOException();
                    if(s.isEmpty())s="{\"version\":1,\"events\":[],\"players\":[],\"draft\":null}";
                    try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
                        out.write(s.getBytes(StandardCharsets.UTF_8));
                    }
                    message(code==SAVE?"已导出本机备份":"已导出使用分析");
                }
            }catch(Exception ex){message("文件读写失败，请检查空间和文件大小");}
        }).start();
    }
    @Override protected void onPause(){
        view.evaluateJavascript("window.usageFocus && window.usageFocus(false)",null);
        super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();
        view.evaluateJavascript("window.usageFocus && window.usageFocus(true)",null);
    }
    @Override public void onBackPressed(){
        view.evaluateJavascript("window.ledgerBack && window.ledgerBack()",r->{if(!"true".equals(r))moveTaskToBack(true);});
    }
}
