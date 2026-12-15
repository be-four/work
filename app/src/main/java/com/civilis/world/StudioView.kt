package com.civilis.world

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.view.View
import android.webkit.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream

@SuppressLint("SetJavaScriptEnabled")
class StudioView(context:Context,private val onSelect:(Int)->Unit,private val onStatus:(String)->Unit):WebView(context){
 private var released=false
 private var last=""
 private var pending=""
 private val host="civilis.local"
 init{
  setBackgroundColor(Color.rgb(24,41,46))
  setLayerType(View.LAYER_TYPE_HARDWARE,null)
  settings.useWideViewPort=true
  settings.loadWithOverviewMode=false
  settings.setSupportZoom(false)
  isVerticalScrollBarEnabled=false
  isHorizontalScrollBarEnabled=false
  overScrollMode=View.OVER_SCROLL_NEVER
  settings.javaScriptEnabled=true
  settings.domStorageEnabled=false
  settings.allowFileAccess=false
  settings.allowContentAccess=false
  settings.javaScriptCanOpenWindowsAutomatically=false
  settings.setSupportMultipleWindows(false)
  settings.mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
  addJavascriptInterface(object{
   @JavascriptInterface fun selected(id:Int){post{if(!released&&id>=0)onSelect(id)}}
   @JavascriptInterface fun status(message:String){post{if(!released)onStatus(message.take(200))}}
  },"NativeWorld")
  webViewClient=object:WebViewClient(){
   override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest)=true
   override fun shouldInterceptRequest(view:WebView,request:WebResourceRequest):WebResourceResponse{
    val u=request.url;val p=u.path.orEmpty()
    if(u.scheme!="https"||u.host!=host||!p.startsWith("/studio/")||p.contains("..")||p.contains("\\"))
     return response(403,"Forbidden")
    val mime=when(p.substringAfterLast('.')){"js"->"text/javascript";"css"->"text/css";"html"->"text/html";else->"application/octet-stream"}
    return try{WebResourceResponse(mime,"UTF-8",context.assets.open(p.removePrefix("/")))}catch(e:Exception){response(404,"Not found")}
   }
   override fun onPageFinished(view:WebView,url:String){if(!released&&pending.isNotEmpty())evaluateJavascript(pending,null);postInvalidateOnAnimation()}
   override fun onReceivedError(view:WebView,request:WebResourceRequest,error:WebResourceError){if(request.isForMainFrame)onStatus("Scene load failed: "+error.description)}
  }
  webChromeClient=object:WebChromeClient(){
   override fun onConsoleMessage(message:ConsoleMessage):Boolean{
    if(message.messageLevel()==ConsoleMessage.MessageLevel.ERROR)post{if(!released)onStatus("Scene: "+message.message().take(180))}
    return true
   }
  }
  loadUrl("https://"+host+"/studio/index.html")
 }
 private fun response(code:Int,reason:String)=WebResourceResponse("text/plain","UTF-8",code,reason,emptyMap(),ByteArrayInputStream(reason.toByteArray()))
 fun updateWorld(state:JSONObject,camera:String,selected:Int,quality:String){
  if(released)return
  // Only rendering data crosses the bridge. No credentials, memories or API configuration.
  val people=JSONArray();val raw=state.optJSONArray("citizens")
  for(i in 0 until (raw?.length()?:0)){val p=raw?.optJSONObject(i)?:continue;val compact=JSONObject()
   for(k in listOf("id","name","sex","age","x","z","health","action","activity"))if(p.has(k))compact.put(k,p.get(k))
   people.put(compact)
  }
  val data=JSONObject().put("day",state.optInt("day")).put("weather",state.optString("weather","clear")).put("citizens",people).put("buildings",state.optJSONArray("buildings")?:JSONArray())
  val args=JSONArray().put(data).put(camera).put(selected).put(quality).toString()
  if(args==last)return
  last=args
  pending="(function(){const a="+args+";if(window.Civilis){window.Civilis.receive(...a)}else{window.pendingCivilis=a}})();"
  evaluateJavascript(pending,null)
 }
 fun release(){if(released)return;released=true;removeJavascriptInterface("NativeWorld");stopLoading();destroy()}
}
