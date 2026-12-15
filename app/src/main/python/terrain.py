"""Shared deterministic geography for simulation and rendering."""
import math
N=96
def river_x(z): return 32+4*math.sin(z*.14)+2*math.sin(z*.31)
def elevation(x,z):
 if not (0<=x<N and 0<=z<N): return -1
 islands=[(33,39,28,34),(77,24,14,18),(73,73,18,15),(22,79,12,10)]
 h=max(1-math.sqrt(((x-a)/rx)**2+((z-b)/rz)**2) for a,b,rx,rz in islands)
 h+=.065*math.sin(x*.31)*math.cos(z*.26)+.035*math.sin((x+z)*.63)
 if 8<z<72 and abs(x-river_x(z))<2 and x<47: h=min(h,.035)
 return h
def land(x,z): return 0<=x<N and 0<=z<N and elevation(x,z)>0
def river(x,z): return land(x,z) and 8<z<72 and abs(x-river_x(z))<1.4
def height(x,z): return elevation(x,z)*7 if land(x,z) else -.25
