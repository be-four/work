package com.civilis.world

import android.content.Intent
import android.os.Bundle
import android.os.Build
import android.media.AudioTrack
import android.media.AudioFormat
import android.media.AudioAttributes
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import kotlin.math.*

private val Ink=Color(0xFF101619)
private val Panel=Color(0xFF1C272A)
private val Accent=Color(0xFFB6D4B0)
private fun JSONArray?.objects():List<JSONObject> = if(this==null)emptyList() else (0 until length()).mapNotNull{optJSONObject(it)}
private fun JSONArray?.strings():List<String> = if(this==null)emptyList() else (0 until length()).map{optString(it)}
class MainActivity:ComponentActivity(){
 override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);WorldStore.init(this)
  setContent{MaterialTheme(colorScheme=darkColorScheme(primary=Accent,background=Ink,surface=Panel,onSurface=Color(0xFFE3ECE4))){Civilis()}}
 }
 override fun onStop(){if(!WorldStore.background.value)WorldStore.pause();super.onStop()}
 @Composable private fun Civilis(){
  val state by WorldStore.state.collectAsState();val ready by WorldStore.ready.collectAsState()
  val running by WorldStore.running.collectAsState();val speed by WorldStore.speed.collectAsState()
  val background by WorldStore.background.collectAsState();val error by WorldStore.error.collectAsState()
  var tab by remember{mutableStateOf("World")};var god by remember{mutableStateOf(false)}
  var camera by remember{mutableStateOf("Orbit")};var quality by remember{mutableStateOf("High")}
  var selected by remember{mutableIntStateOf(0)};var sceneStatus by remember{mutableStateOf("Preparing renderer…")}
  var artError by remember{mutableStateOf("")};var reset by remember{mutableStateOf(false)}
  var audio by remember{mutableStateOf(false)}
  DisposableEffect(audio){val a=if(audio)runCatching{ambient()}.getOrNull()else null;onDispose{a?.release()}}
  Scaffold(containerColor=Ink,bottomBar={NavigationBar{listOf("World","People","Society","Journal","Settings").forEach{t->NavigationBarItem(selected=tab==t,onClick={tab=t},icon={Text(t.take(1),fontWeight=FontWeight.Bold)},label={Text(t,fontSize=10.sp)})}}}){padding->
   Column(Modifier.padding(padding).padding(horizontal=14.dp).fillMaxSize()){
    Row(Modifier.fillMaxWidth().padding(vertical=12.dp),verticalAlignment=Alignment.CenterVertically){
     Column(Modifier.weight(1f)){Text("C I V I L I S",fontWeight=FontWeight.Bold,fontSize=24.sp,color=Accent);Text("PURE AI EXPERIMENT  /  2.1.1",fontSize=10.sp,color=Color.Gray)}
     FilterChip(selected=god,onClick={god=!god},label={Text(if(god)"God mode" else "Observer")})
    }
    if(error.isNotBlank())Text(error,color=MaterialTheme.colorScheme.error)
    if(!ready){LinearProgressIndicator(Modifier.fillMaxWidth());Text("Creating civilization…");return@Column}
    when(tab){
     "World"->{
      Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){Metric("DAY",state.optInt("day").toString());Metric("PEOPLE",state.optInt("population").toString());Metric("WEATHER",state.optString("weather"))}
      Text("AI round: "+state.optInt("round_done")+"/"+state.optInt("round_total")+" · "+state.optString("ai_status"),fontSize=11.sp,color=Accent,maxLines=2)
      Spacer(Modifier.height(8.dp))
      AndroidView(factory={ctx->StudioView(ctx,{id->selected=id},{msg->sceneStatus=msg})},update={it.updateWorld(state,camera,selected,quality)},onRelease={it.release()},modifier=Modifier.fillMaxWidth().weight(1f))
      if(sceneStatus!="Three.js renderer ready")Text(sceneStatus,fontSize=10.sp,color=Color.Gray,maxLines=2)
      val tracked=state.optJSONArray("citizens").objects().firstOrNull{it.optInt("id")==selected}
      if(tracked!=null)Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text(tracked.optString("name")+" · "+tracked.optString("action"),fontSize=13.sp,color=Accent);Text(tracked.optJSONObject("activity")?.optString("status")?:"Awaiting first decision",fontSize=10.sp,maxLines=2)};TextButton(onClick={tab="People"}){Text("Inspect")}}
      Row(Modifier.horizontalScroll(rememberScrollState())){listOf("Orbit","Aerial","Ground","Citizen").forEach{v->FilterChip(selected=camera==v,onClick={camera=v},label={Text(v)},modifier=Modifier.padding(end=5.dp))}}
      Row(verticalAlignment=Alignment.CenterVertically){Button(onClick={if(running)WorldStore.pause() else WorldStore.running.value=true}){Text(if(running)"Pause" else "Run")};Spacer(Modifier.width(12.dp));Text("Polling "+String.format("%.1f",speed),fontSize=12.sp);Slider(value=speed,onValueChange={WorldStore.speed.value=it},valueRange=.25f..10f,modifier=Modifier.weight(1f))}
      if(god)Row(Modifier.horizontalScroll(rememberScrollState())){listOf("clear","rain","drought","storm").forEach{v->OutlinedButton(onClick={WorldStore.intervene("weather","",v)},modifier=Modifier.padding(end=4.dp)){Text(v)}};OutlinedButton(onClick={WorldStore.intervene("resource","food","5")}){Text("+ Food")}}
     }
     "People"->{
      val persons=state.optJSONArray("citizens").objects();val p=persons.firstOrNull{it.optInt("id")==selected}
      LazyColumn(verticalArrangement=Arrangement.spacedBy(8.dp)){
       if(p!=null)item{Block("CITIZEN  /  "+p.optString("name")){
        Text("Age "+p.optDouble("age").toInt()+"   •   "+p.optString("sex")+"   •   "+p.optString("action"))
        Text("Goal: "+p.optString("goal"));Text("Clan: "+p.optString("group").ifBlank{"Independent"})
        Text("Grid "+p.optInt("x")+", "+p.optInt("z")+" · ID "+p.optInt("id"))
        p.optJSONObject("activity")?.let{a->Text("LATEST VERIFIED ACTION",color=Accent,fontWeight=FontWeight.Bold,fontSize=11.sp);Text(a.optString("source")+" · "+a.optString("action"));Text(a.optString("model"),fontSize=11.sp);Text(a.optString("reason"),fontSize=12.sp);Text(a.optString("status"),fontSize=12.sp)}
        Text("Reflection: "+p.optString("reflection"),fontSize=12.sp);Text("Messages",color=Accent);p.optJSONArray("messages").objects().takeLast(6).forEach{m->Text("From #"+(m.optInt("from")+1)+": "+m.optString("message"),fontSize=11.sp)};Text("Recent action trace",color=Accent)
        p.optJSONArray("trace").objects().takeLast(12).reversed().forEach{a->Text("Day "+a.optInt("day")+" · "+a.optString("source")+" · "+a.optString("action"),fontSize=11.sp,fontWeight=FontWeight.Medium);Text(a.optString("status"),fontSize=11.sp)}
        listOf("health","hunger","thirst","energy").forEach{k->Text(k.replaceFirstChar{it.uppercase()}+" "+p.optDouble(k).toInt());LinearProgressIndicator(progress={p.optDouble(k).toFloat()/100f},modifier=Modifier.fillMaxWidth())}
        Text("Inventory: "+p.optJSONObject("stock").toString());Text("Traits: "+p.optJSONObject("traits").toString());Text("Knowledge: "+p.optJSONArray("knowledge").strings().joinToString())
        Text("Family: partner "+p.optInt("partner")+" • children "+p.optJSONArray("children"))
        Text("Relationships: "+p.optJSONObject("relations"));Text("Memories")
        p.optJSONArray("memory").strings().takeLast(8).forEach{Text("· "+it,fontSize=12.sp)}
        if(god)Row{OutlinedButton(onClick={WorldStore.intervene("health",selected.toString(),"100")}){Text("Heal")};OutlinedButton(onClick={WorldStore.intervene("food",selected.toString(),"18")}){Text("Feed")}}
        Button(onClick={camera="Citizen";tab="World"}){Text("Track citizen")}
       }}
       items(persons,key={it.optInt("id")}){v->Card(onClick={selected=v.optInt("id")},modifier=Modifier.fillMaxWidth()){Row(Modifier.padding(14.dp),verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text(v.optString("name"),fontWeight=FontWeight.Bold);Text(v.optString("action")+"  •  "+v.optDouble("age").toInt()+" years",fontSize=12.sp)};Text(v.optDouble("health").toInt().toString(),color=Accent)}}}
      }
     }
     "Society"->LazyColumn(verticalArrangement=Arrangement.spacedBy(10.dp)){
      item{Block("DEMOGRAPHICS"){Text("Population "+state.optInt("population")+" / 500");Text("Births "+state.optInt("births")+"  •  Deaths "+state.optInt("deaths"));Text("Shelters "+(state.optJSONArray("buildings")?.length()?:0));Text("History: "+state.optJSONArray("history").objects().takeLast(5).joinToString{"day "+it.optInt("day")+": "+it.optInt("population")})}}
      item{Block("RESOURCES"){val r=state.optJSONObject("resources")?:JSONObject();r.keys().forEach{k->Row(Modifier.fillMaxWidth()){Text(k,Modifier.weight(1f));Text(r.optDouble(k).toInt().toString());if(god)TextButton(onClick={WorldStore.intervene("resource",k,"-5")}){Text("−")};if(god)TextButton(onClick={WorldStore.intervene("resource",k,"5")}){Text("+")}}}}}
      item{Block("TECHNOLOGY"){val discovered=state.optJSONArray("technology").strings();Text(if(discovered.isEmpty())"No discoveries yet" else discovered.joinToString("  •  "));listOf("fire","stone tools","shelter","farming","pottery","boats","writing","currency","metallurgy","engineering","electricity","computing").forEach{Text((if(it in discovered)"✓ " else "○ ")+it)}}}
      item{Block("GOVERNMENT & CULTURE"){val g=state.optJSONObject("groups")?:JSONObject();if(g.length()==0)Text("No clans formed");g.keys().forEach{k->Text(k,color=Accent);Text(g.optJSONObject(k).toString())};Text("Emergent symbols: "+state.optJSONObject("lexicon"));Text("Market index: "+state.optJSONObject("market"))}}
     }
     "Journal"->LazyColumn(verticalArrangement=Arrangement.spacedBy(6.dp)){items(state.optJSONArray("events").objects().reversed()){v->Block("DAY "+v.optInt("day")){Text(v.optString("text"))}}}
     "Settings"->LazyColumn(verticalArrangement=Arrangement.spacedBy(10.dp)){
      item{Block("GEMINI INTELLIGENCE"){Text("Status: "+state.optString("ai_status"));Text("Daily requests: "+state.optInt("ai_calls"));Text("Pure Gemini only. No offline decisions. All living round participants must receive a model response before the next day.");Text("Five encrypted profiles; select one explicitly. No automatic quota bypass. Verify model prices in AI Studio before running.")}}
      items((0..4).toList()){i->ProfileEditor(i)}
      item{Block("SIMULATION"){Row(verticalAlignment=Alignment.CenterVertically){Text("Background execution",Modifier.weight(1f));Switch(checked=background,onCheckedChange={v->if(v){val intent=Intent(this@MainActivity,WorldService::class.java);if(Build.VERSION.SDK_INT>=26)startForegroundService(intent)else startService(intent)}else stopService(Intent(this@MainActivity,WorldService::class.java))})};Row(verticalAlignment=Alignment.CenterVertically){Text("Ambient sound",Modifier.weight(1f));Switch(checked=audio,onCheckedChange={audio=it})};Text("Graphics");Row{listOf("Low","High","Ultra").forEach{q->FilterChip(selected=quality==q,onClick={quality=q},label={Text(q)},modifier=Modifier.padding(end=3.dp))}};OutlinedButton(onClick={reset=true}){Text("Reset world")}}}
     }
    }
   }
  }
  if(reset)AlertDialog(onDismissRequest={reset=false},title={Text("Reset civilization?")},text={Text("Current pure AI world will be replaced. Your older hybrid save remains separate.")},confirmButton={TextButton(onClick={WorldStore.reset();reset=false}){Text("Reset")}},dismissButton={TextButton(onClick={reset=false}){Text("Cancel")}})
 }
 @Composable private fun ProfileEditor(i:Int){
  val p=WorldStore.profiles;val scope=rememberCoroutineScope()
  var key by remember(i){mutableStateOf("")};var model by remember(i){mutableStateOf(p.model(i))}
  var selected by remember{mutableIntStateOf(p.selected)};var budget by remember{mutableStateOf(p.budget.toString())}
  var status by remember{mutableStateOf("")};var models by remember{mutableStateOf(emptyList<String>())};var busy by remember{mutableStateOf(false)}
  Block("API PROFILE "+(i+1)){
   OutlinedTextField(value=key,onValueChange={key=it},label={Text("API key (blank preserves saved key)")},visualTransformation=PasswordVisualTransformation(),singleLine=true,modifier=Modifier.fillMaxWidth())
   OutlinedTextField(value=model,onValueChange={model=it},label={Text("Model ID / custom model")},singleLine=true,modifier=Modifier.fillMaxWidth())
   Row(Modifier.horizontalScroll(rememberScrollState())){listOf("gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-2.5-flash-lite","gemini-2.5-flash").forEach{m->TextButton(onClick={model=m}){Text(m.removePrefix("gemini-"))}}}
   OutlinedButton(enabled=!busy,onClick={busy=true;scope.launch{runCatching{WorldStore.models(key.ifBlank{p.key(i)})}.onSuccess{models=it.optJSONArray("models").strings();status=it.optString("status")}.onFailure{status="Connection failed"};busy=false}}){Text(if(busy)"Connecting…" else "Discover models")}
   if(models.isNotEmpty())Column(Modifier.heightIn(max=180.dp).verticalScroll(rememberScrollState())){models.forEach{m->TextButton(onClick={model=m}){Text(m)}}}
   OutlinedTextField(value=budget,onValueChange={budget=it.filter(Char::isDigit).take(3)},label={Text("Global daily request cap 0–500")},modifier=Modifier.fillMaxWidth())
   Row{Button(onClick={runCatching{p.save(i,key.ifBlank{p.key(i)},model.trim());p.budget=(budget.toIntOrNull()?:50).coerceIn(0,500);p.selected=i;selected=i;WorldStore.configure();key="";status="Saved and selected"}.onFailure{status="Save failed"}}){Text("Save & use")};TextButton(onClick={runCatching{p.save(i,"",model);WorldStore.configure();status="Key removed";key=""}}){Text("Clear")}}
   Text(status.ifBlank{if(selected==i)"Configured selection" else "Inactive"},fontSize=12.sp)
  }
 }
 @Composable private fun Metric(label:String,value:String){Column{Text(label,fontSize=10.sp,color=Color.Gray);Text(value,fontSize=20.sp,fontWeight=FontWeight.SemiBold,color=Accent)}}
 @Composable private fun Block(title:String,body:@Composable ColumnScope.()->Unit){Card(shape=RoundedCornerShape(14.dp),colors=CardDefaults.cardColors(containerColor=Panel),modifier=Modifier.fillMaxWidth()){Column(Modifier.padding(15.dp),verticalArrangement=Arrangement.spacedBy(7.dp)){Text(title,color=Accent,fontSize=12.sp,fontWeight=FontWeight.Bold);body()}}}
 private fun ambient():AudioTrack{
  val sr=22050;val data=ShortArray(sr*8);val rng=java.util.Random(142);var wind=0.0
  for(i in data.indices){val t=i.toDouble()/sr;wind=wind*.985+rng.nextGaussian()*.015;val envelope=.5-.5*cos(2*PI*t/8);data[i]=((wind*.20+(sin(2*PI*55*t)+sin(2*PI*82.5*t)*.35)*.018)*envelope*32767).toInt().coerceIn(-32768,32767).toShort()}
  val track=AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()).setAudioFormat(AudioFormat.Builder().setSampleRate(sr).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build()).setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(data.size*2).build()
  track.write(data,0,data.size);track.setLoopPoints(0,data.size,-1);track.setVolume(.35f);track.play();return track
 }
}
