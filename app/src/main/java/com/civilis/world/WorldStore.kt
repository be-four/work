package com.civilis.world

import android.app.*
import android.content.*
import android.os.*
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class Profiles(context: Context) {
 private val prefs=context.getSharedPreferences("profiles",0)
 private fun secret(): SecretKey {
  val ks=KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  (ks.getKey("civilis-key",null) as? SecretKey)?.let { return it }
  return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply {
   init(KeyGenParameterSpec.Builder("civilis-key",KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
  }.generateKey()
 }
 fun key(i:Int):String = runCatching {
  val data=Base64.decode(prefs.getString("k"+i,"")!!,Base64.NO_WRAP)
  if(data.size<13) return ""
  val c=Cipher.getInstance("AES/GCM/NoPadding")
  c.init(Cipher.DECRYPT_MODE,secret(),GCMParameterSpec(128,data.copyOfRange(0,12)))
  String(c.doFinal(data.copyOfRange(12,data.size)),Charsets.UTF_8)
 }.getOrDefault("")
 fun model(i:Int)=prefs.getString("m"+i,"gemini-2.5-flash-lite")!!
 fun save(i:Int,key:String,model:String) {
  val c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,secret())
  val data=Base64.encodeToString(c.iv+c.doFinal(key.toByteArray()),Base64.NO_WRAP)
  prefs.edit().putString("k"+i,data).putString("m"+i,model).apply()
 }
 var selected:Int
  get()=prefs.getInt("selected",0).coerceIn(0,4)
  set(v){prefs.edit().putInt("selected",v).apply()}
 var budget:Int
  get()=prefs.getInt("budget",250)
  set(v){prefs.edit().putInt("budget",v).apply()}
}
object WorldStore {
 val state=MutableStateFlow(JSONObject())
 val error=MutableStateFlow("")
 val running=MutableStateFlow(false)
 val speed=MutableStateFlow(2f)
 val background=MutableStateFlow(false)
 val ready=MutableStateFlow(false)
 val scope=CoroutineScope(SupervisorJob()+Dispatchers.IO)
 private lateinit var app:Context
 lateinit var profiles:Profiles
 private val sim=Dispatchers.IO.limitedParallelism(1)
 private var started=false
 private fun mod()=Python.getInstance().getModule("civilis")
 private fun path()=File(app.filesDir,"world-pure-v1.db").absolutePath
 @Synchronized fun init(c:Context) {
  if(started)return
  started=true;app=c.applicationContext;profiles=Profiles(app)
  if(!Python.isStarted()) Python.start(AndroidPlatform(app))
  scope.launch(sim) {
   try {state.value=JSONObject(mod().callAttr("initialize_pure",path()).toString());applyProfile();ready.value=true
    while(isActive){if(running.value){state.value=JSONObject(mod().callAttr("pure_tick",path()).toString())};delay((1000/speed.value).toLong().coerceAtLeast(250))}
   }catch(e:Exception){error.value="Simulation error: "+e.javaClass.simpleName;running.value=false}
  }
 }
 fun applyProfile(){val p=profiles;mod().callAttr("configure_pure",p.key(p.selected),p.model(p.selected),p.budget)}
 fun configure(){running.value=false;scope.launch(Dispatchers.IO){runCatching{applyProfile()}.onFailure{error.value="Profile could not be applied"}}}
 suspend fun models(key:String):JSONObject=withContext(Dispatchers.IO){JSONObject(mod().callAttr("list_models",key).toString())}
 suspend fun worldFile():File=withContext(Dispatchers.IO){
  val f=File(app.cacheDir,"civilis-world-v11.glb")
  if(!f.exists()) {val temp=File(app.cacheDir,"civilis-world-v11.tmp");app.assets.open("world/civilis-world.glb").use{src->temp.outputStream().use{dst->src.copyTo(dst)}};check(temp.renameTo(f))}
  f
 }
 fun pause(){running.value=false;scope.launch(Dispatchers.IO){if(ready.value)runCatching{mod().callAttr("cancel_pure");mod().callAttr("save",path());state.value=JSONObject(mod().callAttr("pure_snapshot").toString())}}}
 fun reset(){pause();scope.launch(sim){state.value=JSONObject(mod().callAttr("reset_pure",path(),142).toString())}}
 fun intervene(kind:String,target:String,value:String){scope.launch(sim){runCatching{state.value=JSONObject(mod().callAttr("intervene",kind,target,value,path()).toString())}.onFailure{error.value="Invalid intervention"}}}
}
class WorldService:Service(){
 override fun onBind(intent:Intent?) : IBinder?=null
 override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
  val nm=getSystemService(NOTIFICATION_SERVICE) as NotificationManager
  if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(NotificationChannel("world","Civilization simulation",NotificationManager.IMPORTANCE_LOW))
  val pi=PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE)
  val builder=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,"world") else Notification.Builder(this)
  startForeground(1,builder.setContentTitle("CIVILIS world active").setContentText("Local simulation is running").setSmallIcon(android.R.drawable.ic_menu_compass).setContentIntent(pi).build())
  WorldStore.init(this);WorldStore.background.value=true
  return START_NOT_STICKY
 }
 override fun onDestroy(){WorldStore.background.value=false;WorldStore.pause();super.onDestroy()}
}
