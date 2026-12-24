"""Rough regions of Africa from coordinates. 'southern' is the box used for the first version (south of 15 S)."""
import numpy as np, shapely
C=[(-5.9,35.95),(-2,35.4),(3,37.1),(7.5,37.2),(10,37.5),(11.1,37.1),(11.2,34),(15.3,32.6),(20,31.2),(20.1,32.9),(23.2,32.9),(25.2,31.8),(29,31.2),(32.3,31.5),(34.25,31.3),(34.85,29.5),(34.3,27.7),(35.6,23.9),(37.5,20),(39.5,15.7),(43.15,12.6),(43.5,11.6),(51.3,12),(51.3,10.4),(46,2),(41.5,-2),(40.7,-10.5),(41,-15),(35.6,-24),(33,-28.5),(30,-32),(25.7,-34.3),(20,-35),(17.9,-34.4),(14.3,-22.5),(11.6,-17),(13.4,-9),(8.6,-.7),(9.3,4),(4.4,6.1),(-7.5,4.2),(-13.5,8.5),(-17.6,14.7),(-17.2,21),(-13.3,27.8),(-9.9,31),(-6.9,34)]
LAND=shapely.Polygon(C).buffer(.15).difference(shapely.Polygon([(34.3,31.6),(34.93,29.45),(37,29),(37,32)])).difference(shapely.box(-20,36,0,40))
LAND=LAND.union(shapely.box(8.3,3.1,9,3.9)).union(shapely.box(39,-6.6,39.9,-4.8))   # Bioko, Zanzibar and Pemba
MAD=shapely.box(43,-25.8,50.7,-11.8)
def region(lat,lon):
    lat,lon=np.asarray(lat,float),np.asarray(lon,float); p=shapely.points(lon,lat); land=shapely.contains(LAND,p); mad=shapely.contains(MAD,p)
    r=np.where(lat<=-15,'southern',np.where(lat>18,'north',np.where(lon>=29.5,'east',np.where(np.where(lat<7,lon<8.7,lon<13.5),'west','central'))))
    r=np.where((lat>=16)&(lon>=36)&(lat<18),'east',r); r=np.where(mad,'madagascar',np.where(land,r,''))
    return np.where((r=='')&(lat>=-35)&(lat<=-15)&(lon>=11)&(lon<=41),'southern',r)   # includes the sea off southern Africa (sea snakes)
