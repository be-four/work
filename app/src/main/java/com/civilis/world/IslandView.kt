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

class IslandView(context:Context, file:File):SurfaceView(context), Choreographer.FrameCallback {
 companion object { init { Utils.init() } }
 private val viewer=ModelViewer(this, manipulator=null)
 private var active=false
 private var angle=.55
 private var distance=105.0
 private var tilt=.78
 private var tx=0.0;private var tz=0.0
 private var lastX=0f;private var lastY=0f
 private var mode="Orbit"
 private var focus:JSONObject?=null
 private var day=0
 private var weather="clear"
 private var previous:JSONObject?=null
 private val citizenSlots=IntArray(500)
 private val houseSlots=IntArray(500)
 private val scale=ScaleGestureDetector(context,object:ScaleGestureDetector.SimpleOnScaleGestureListener(){
  override fun onScale(d:ScaleGestureDetector):Boolean{distance=(distance/d.scaleFactor).coerceIn(4.0,200.0);return true}
 })
 init{
  val bytes=file.readBytes();val buffer=ByteBuffer.allocateDirect(bytes.size).apply{put(bytes);flip()}
  viewer.loadModelGlb(buffer)
  viewer.scene.skybox=Skybox.Builder().color(.075f,.15f,.20f,1f).build(viewer.engine)
  val sh=floatArrayOf(.65f,.69f,.75f,0f,0f,0f,0f,0f,0f)
  viewer.scene.indirectLight=IndirectLight.Builder().irradiance(1,sh).intensity(22000f).build(viewer.engine)
  viewer.asset?.let{a->for(i in 0 until 500){citizenSlots[i]=a.getFirstEntityByName("citizen_"+i);houseSlots[i]=a.getFirstEntityByName("house_"+i)}}
 }
 private fun height(x:Int,z:Int):Float{
  val islands=arrayOf(doubleArrayOf(33.0,39.0,28.0,34.0),doubleArrayOf(77.0,24.0,14.0,18.0),doubleArrayOf(73.0,73.0,18.0,15.0),doubleArrayOf(22.0,79.0,12.0,10.0))
  var h=islands.maxOf{1-sqrt(((x-it[0])/it[2]).pow(2)+((z-it[1])/it[3]).pow(2))}
  h+=.065*sin(x*.31)*cos(z*.26)+.035*sin((x+z)*.63)
  if(z>8&&z<72&&abs(x-(32+4*sin(z*.14)+2*sin(z*.31)))<2&&x<47)h=min(h,.035)
  return if(h>0)(h*7).toFloat() else -.25f
 }
 private fun transform(entity:Int,x:Float,y:Float,z:Float,s:Float){
  if(entity==0)return
  val tm=viewer.engine.transformManager;val inst=tm.getInstance(entity)
  if(inst!=0)tm.setTransform(inst,floatArrayOf(s,0f,0f,0f,0f,s,0f,0f,0f,0f,s,0f,x,y,z,1f))
 }
 fun updateWorld(state:JSONObject,camera:String,selected:Int,quality:String){
  if(mode!=camera){mode=camera;distance=when(mode){"Ground"->9.0;"Citizen"->13.0;"Aerial"->120.0;else->90.0};tilt=if(mode=="Ground").15 else if(mode=="Aerial")1.35 else .65}
  viewer.view.setShadowingEnabled(quality!="Low")
  if(previous===state && camera!="Citizen")return
  previous=state;day=state.optInt("day");weather=state.optString("weather")
  val people=state.optJSONArray("citizens");val houses=state.optJSONArray("buildings");focus=null
  for(i in 0 until 500){
   val p=people?.optJSONObject(i)
   if(p==null)transform(citizenSlots[i],0f,-30f,0f,.001f) else{
    val x=p.optInt("x");val z=p.optInt("z");val s=if(p.optDouble("age")<12).65f else 1f
    transform(citizenSlots[i],x-48f+(p.optInt("id")%5)*.11f,height(x,z),z-48f,s)
    if(p.optInt("id")==selected || (focus==null&&i==0))focus=p
   }
   val h=houses?.optJSONObject(i)
   if(h==null)transform(houseSlots[i],0f,-30f,0f,.001f) else {
    val x=h.optInt("x");val z=h.optInt("z");transform(houseSlots[i],x-48f,height(x,z),z-48f,1f)
   }
  }
  if(mode=="Ground"||mode=="Citizen")focus?.let{tx=it.optInt("x")-48.0;tz=it.optInt("z")-48.0}
  val light=viewer.engine.lightManager;val li=light.getInstance(viewer.light)
  val phase=day*.18; val intensity=if(weather=="storm")35000f else (50000+35000*abs(sin(phase))).toFloat()
  light.setIntensity(li,intensity);light.setDirection(li,cos(phase).toFloat()*.65f,-.8f,sin(phase).toFloat()*.65f)
 }
 override fun onAttachedToWindow(){super.onAttachedToWindow();active=true;Choreographer.getInstance().postFrameCallback(this)}
 override fun onDetachedFromWindow(){active=false;Choreographer.getInstance().removeFrameCallback(this);super.onDetachedFromWindow()}
 override fun doFrame(t:Long){
  if(!active)return
  val cy=if(mode=="Ground"||mode=="Citizen")focus?.let{height(it.optInt("x"),it.optInt("z")).toDouble()+.8}?:1.0 else 0.0
  viewer.camera.lookAt(tx+distance*cos(tilt)*sin(angle),cy+distance*sin(tilt),tz+distance*cos(tilt)*cos(angle),tx,cy,tz,0.0,1.0,0.0)
  viewer.render(t);Choreographer.getInstance().postFrameCallback(this)
 }
 override fun onTouchEvent(e:MotionEvent):Boolean{
  scale.onTouchEvent(e)
  when(e.actionMasked){
   MotionEvent.ACTION_DOWN->{lastX=e.x;lastY=e.y;return true}
   MotionEvent.ACTION_MOVE->{if(!scale.isInProgress&&e.pointerCount==1){angle+=(e.x-lastX)*.008;tilt=(tilt+(e.y-lastY)*.005).coerceIn(.08,1.48)};lastX=e.x;lastY=e.y}
   MotionEvent.ACTION_UP->performClick()
  };return true
 }
 override fun performClick():Boolean{super.performClick();return true}
}
