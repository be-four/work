package com.civilis.world

import android.content.Context
import android.view.Choreographer
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.SurfaceView
import com.google.android.filament.*
import com.google.android.filament.utils.ModelViewer
import com.google.android.filament.utils.Utils
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import kotlin.math.*

class IslandView(context:Context,file:File):SurfaceView(context),Choreographer.FrameCallback {
 companion object { init { Utils.init() } }
 private val viewer=ModelViewer(this,manipulator=null)
 private var active=false
 private var angle=.55;private var distance=105.0;private var tilt=.95
 private var tx=0.0;private var tz=0.0;private var ty=2.0
 private var lastX=0f;private var lastY=0f
 private var mode="Orbit";private var quality="High";private var selectedId=0
 private var day=0;private var weather="clear";private var previous:JSONObject?=null
 private val citizenSlots=IntArray(500);private val houseSlots=IntArray(500)
 private val slots=HashMap<Int,Int>()
 private val xNow=FloatArray(500);private val zNow=FloatArray(500);private val xGoal=FloatArray(500);private val zGoal=FloatArray(500)
 private val sizes=FloatArray(500);private val facing=FloatArray(500);private val visible=BooleanArray(500)
 private var tracked=-1;private var lastFrame=0L
 private val scale=ScaleGestureDetector(context,object:ScaleGestureDetector.SimpleOnScaleGestureListener(){
  override fun onScale(d:ScaleGestureDetector):Boolean{distance=(distance/d.scaleFactor).coerceIn(if(mode=="Citizen")2.6 else 5.0,210.0);return true}
 })
 init{
  val bytes=file.readBytes();val buffer=ByteBuffer.allocateDirect(bytes.size).apply{put(bytes);flip()}
  viewer.loadModelGlb(buffer)
  viewer.scene.skybox=Skybox.Builder().color(.23f,.40f,.54f,1f).build(viewer.engine)
  val sh=floatArrayOf(.72f,.78f,.85f,0f,0f,0f,0f,0f,0f)
  viewer.scene.indirectLight=IndirectLight.Builder().irradiance(1,sh).intensity(28000f).build(viewer.engine)
  viewer.view.setPostProcessingEnabled(true)
  viewer.view.setAntiAliasing(View.AntiAliasing.FXAA)
  viewer.asset?.let{a->for(i in 0 until 500){citizenSlots[i]=a.getFirstEntityByName("citizen_"+i);houseSlots[i]=a.getFirstEntityByName("house_"+i)}}
 }
 private val islands=arrayOf(doubleArrayOf(33.0,39.0,28.0,34.0),doubleArrayOf(77.0,24.0,14.0,18.0),doubleArrayOf(73.0,73.0,18.0,15.0),doubleArrayOf(22.0,79.0,12.0,10.0))
 private fun height(x:Double,z:Double):Double{
  if(x<0||x>=96||z<0||z>=96)return -.25
  var h=islands.maxOf{1-sqrt(((x-it[0])/it[2]).pow(2)+((z-it[1])/it[3]).pow(2))}
  h+=.065*sin(x*.31)*cos(z*.26)+.035*sin((x+z)*.63)
  if(z>8&&z<72&&abs(x-(32+4*sin(z*.14)+2*sin(z*.31)))<2&&x<47)h=min(h,.035)
  return if(h>0)h*7 else -.25
 }
 private fun ground(x:Double,z:Double):Double {
  val gx=x+48;val gz=z+48
  return max(height(gx,gz),if(gz>8&&gz<72&&abs(gx-(32+4*sin(gz*.14)+2*sin(gz*.31)))<1.4) .285 else -.10)
 }
 private fun transform(entity:Int,x:Float,y:Float,z:Float,s:Float,a:Float=0f){
  if(entity==0)return
  val tm=viewer.engine.transformManager;val inst=tm.getInstance(entity)
  val c=cos(a)*s;val q=sin(a)*s
  if(inst!=0)tm.setTransform(inst,floatArrayOf(c,0f,-q,0f,0f,s,0f,0f,q,0f,c,0f,x,y,z,1f))
 }
 fun updateWorld(state:JSONObject,camera:String,selected:Int,quality:String){
  val modeChanged=mode!=camera
  if(modeChanged){mode=camera;distance=when(mode){"Ground"->6.0;"Citizen"->3.8;"Aerial"->125.0;else->105.0};tilt=when(mode){"Ground"->.34;"Citizen"->.30;"Aerial"->1.36;else->.95};if(mode=="Orbit"||mode=="Aerial"){tx=0.0;tz=0.0;ty=2.0}}
  if(this.quality!=quality){this.quality=quality}
  viewer.view.setShadowingEnabled(quality!="Low")
  if(previous===state&&!modeChanged&&selectedId==selected)return
  selectedId=selected;previous=state;day=state.optInt("day");weather=state.optString("weather")
  val people=state.optJSONArray("citizens");val houses=state.optJSONArray("buildings")
  val ids=(0 until (people?.length()?:0)).mapNotNull{people?.optJSONObject(it)}.map{it.optInt("id")}.toSet()
  val removed=slots.keys.filter{it !in ids}
  for(id in removed){val i=slots.remove(id)?:continue;visible[i]=false;transform(citizenSlots[i],0f,-1000f,0f,.001f)}
  for(j in 0 until (people?.length()?:0)){
   val p=people?.optJSONObject(j)?:continue;val id=p.optInt("id")
   val old=slots[id];val i=old?:if(id<50&&!visible[id])id else (50 until 500).firstOrNull{!visible[it]}?: (0 until 500).firstOrNull{!visible[it]}?:continue
   slots[id]=i
   val x=p.optInt("x")-48f+(id%5)*.14f;val z=p.optInt("z")-48f+((id/5)%5)*.13f
   if(!visible[i]){xNow[i]=x;zNow[i]=z;visible[i]=true}
   val dx=x-xGoal[i];val dz=z-zGoal[i];if(old!=null&&abs(dx)+abs(dz)>.05f)facing[i]=atan2(dx,dz)
   xGoal[i]=x;zGoal[i]=z;sizes[i]=if(p.optDouble("age")<12).64f else 1f
  }
  tracked=slots[selected]?:slots.values.firstOrNull()?:-1
  for(i in 0 until 500){
   val h=houses?.optJSONObject(i)
   if(h==null)transform(houseSlots[i],0f,-1000f,0f,.001f)else{
    val x=h.optInt("x")-48f;val z=h.optInt("z")-48f;transform(houseSlots[i],x,ground(x.toDouble(),z.toDouble()).toFloat(),z,1f)
   }
  }
  val light=viewer.engine.lightManager;val li=light.getInstance(viewer.light)
  val phase=day*.045;val intensity=if(weather=="storm")42000f else 76000f
  light.setIntensity(li,intensity);light.setDirection(li,cos(phase).toFloat()*.45f,-.86f,sin(phase).toFloat()*.45f)
 }
 override fun onAttachedToWindow(){super.onAttachedToWindow();active=true;lastFrame=0;Choreographer.getInstance().postFrameCallback(this)}
 override fun onDetachedFromWindow(){active=false;Choreographer.getInstance().removeFrameCallback(this);super.onDetachedFromWindow()}
 override fun doFrame(t:Long){
  if(!active)return
  val dt=if(lastFrame==0L).016 else ((t-lastFrame)/1e9).coerceIn(.001,.1);lastFrame=t
  val lerp=(1-exp(-dt*7)).toFloat()
  for(i in 0 until 500)if(visible[i]){
   val moving=abs(xGoal[i]-xNow[i])+abs(zGoal[i]-zNow[i])>.035f
   xNow[i]+=(xGoal[i]-xNow[i])*lerp;zNow[i]+=(zGoal[i]-zNow[i])*lerp
   val x=xNow[i];val z=zNow[i];val y=ground(x.toDouble(),z.toDouble()).toFloat()+if(moving)(abs(sin(t/1e9*12+i))*0.045).toFloat() else 0f
   transform(citizenSlots[i],x,y,z,sizes[i],facing[i])
  }
  if((mode=="Ground"||mode=="Citizen")&&tracked>=0&&visible[tracked]){
   val x=xNow[tracked].toDouble();val z=zNow[tracked].toDouble()
   tx+=(x-tx)*lerp;tz+=(z-tz)*lerp;ty=ground(tx,tz)+if(mode=="Citizen")1.03 else .92
  }
  // Clamp the whole camera sightline above the landscape, not only the target.
  val ex=tx+distance*cos(tilt)*sin(angle);val ez=tz+distance*cos(tilt)*cos(angle)
  var ey=ty+distance*sin(tilt)
  for(j in 1..16){val f=j/16.0;val gx=tx+(ex-tx)*f;val gz=tz+(ez-tz)*f;val safe=ground(gx,gz)+.35;ey=max(ey,ty+(safe-ty)/f)}
  if(width>0&&height>0)viewer.camera.setProjection(47.0,width.toDouble()/height.toDouble(),.08,600.0,Camera.Fov.VERTICAL)
  viewer.camera.lookAt(ex,ey,ez,tx,ty,tz,0.0,1.0,0.0)
  viewer.render(t);Choreographer.getInstance().postFrameCallback(this)
 }
 override fun onTouchEvent(e:MotionEvent):Boolean{
  scale.onTouchEvent(e)
  when(e.actionMasked){
   MotionEvent.ACTION_DOWN->{lastX=e.x;lastY=e.y;return true}
   MotionEvent.ACTION_MOVE->{if(!scale.isInProgress&&e.pointerCount==1){angle+=(e.x-lastX)*.008;tilt=(tilt+(e.y-lastY)*.005).coerceIn(.25,1.48)};lastX=e.x;lastY=e.y}
   MotionEvent.ACTION_UP->performClick()
  };return true
 }
 override fun performClick():Boolean{super.performClick();return true}
}
