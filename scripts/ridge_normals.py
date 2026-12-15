"""Estimate short-wavelength snow normals, never elevations, from winter light.
Only offline, before node scripts/build_ridge_mesh.mjs ... --slopes --detail ...
"""
import argparse
from pathlib import Path

import numpy as np
from scipy.fft import rfft2, irfft2, rfftfreq, fftfreq
from scipy.ndimage import gaussian_filter, map_coordinates

from build_winter_cover import align_bands, SOURCES, SOUTH

# Scene-centre view:sun_azimuth and view:sun_elevation in degrees from
# the corresponding Earth Search Sentinel-2 L2A STAC items.
LIGHT = {
    "S2B_45TWJ_20250127_0_L2A": (162.70703, 26.07080),
    "S2B_45UWP_20250206_0_L2A": (162.05550, 24.44408),
    "S2B_45UWP_20250127_0_L2A": (163.04491, 21.71991),
    "S2B_45TWN_20250127_0_L2A": (162.98622, 22.58949),
    "S2B_44TNQ_20250212_0_L2A": (160.12929, 29.55789),
    "S2B_45TYM_20250203_0_L2A": (162.26830, 25.36429),
    "S2B_44TQP_20250110_0_L2A": (163.86278, 22.73592),
    "S2B_44SLF_20250202_0_L2A": (157.60855, 33.68377),
    "S2C_49RDQ_20250129_0_L2A": (155.52733, 37.25232),
    "S2B_45TYN_20250203_0_L2A": (162.38970, 24.50700),
}


def invert(signal, azimuth):
    # Linearized Lambertian shading, after normalizing for solar altitude.
    # The Fourier transform of a gradient is parallel to the wave vector k.
    # Recover the vector from its projection onto the horizontal light ray.
    # Damp frequencies nearly perpendicular to the light. Never guess a
    # missing DC component or allow a shadow edge to make a long streak.
    z, x = signal.shape
    a = np.deg2rad(azimuth)
    kx = rfftfreq(x).astype('f')[None, :]
    kz = fftfreq(z).astype('f')[:, None]
    proj = kx*float(np.sin(a))-kz*float(np.cos(a))
    norm = kx*kx + kz*kz
    coef = rfft2(signal)*proj / (proj*proj+.16*norm+.00021)
    return irfft2(coef*kx), irfft2(coef*kz)


def normals(cache, resort):
    green, nir, swir, classes = align_bands(cache, resort, regular=True)
    size=len(green)
    item=SOURCES[resort][0]
    az, elevation=LIGHT[item]
    gain=np.tan(np.deg2rad(elevation))
    if resort=='jiangjunshan':
        # The two solar directions differ by less than a degree. Use
        # a common azimuth and vary the altitude through the overlap.
        strip=np.clip((np.arange(size, dtype='f')-size/2-535)/212,0,1)[:, None]
        gain=gain+strip*(np.tan(np.deg2rad(LIGHT[SOUTH][1]))-gain)
        az=.5*(az+LIGHT[SOUTH][0])
    index=(green-swir)/np.maximum(1.,green+swir)
    # Keep buildings, vegetation, water and cloud out of the inversion.
    snow=np.clip((index-.60)/.235,0,1)*(classes==11)*(nir>1480)
    weight=gaussian_filter(snow.astype('f'),1.6)
    valid=snow*np.clip((weight-.59)*3.,0,1)
    light=np.log(np.maximum(2100.,.73*green+.27*nir))
    # Do not mix dark bare rock into the mean irradiance of nearby snow.
    mean=gaussian_filter(light*snow,3.47)/np.maximum(.01,gaussian_filter(snow,3.47))
    signal=(.31*np.tanh((light-mean)/.31)*(gain+.17)*valid).astype('f')
    # Pad all edges before deconvolution, including genuine tile edges.
    end=np.minimum(np.arange(size),np.arange(size)[::-1])
    edge=np.clip((end-14)/36,0,1).astype('f')
    mask=edge[:, None]*edge[None, :]
    east, south=invert(signal*mask,az)
    weight=mask*valid
    # Resample into the same non-linear chart as ridge_material.mjs.
    p=(np.arange(1280)+.5-640)*16
    distance=p+np.sign(p)*np.maximum(0,np.abs(p)-5120)**2/1474.56
    x,z=np.meshgrid(distance*.10+(size-1)/2,distance*.10+(size-1)/2)
    span=np.maximum(0.,np.abs(p)-5120)/737.28
    mix=np.clip(np.maximum(span[:,None],span[None,:])*.55,0,1).astype('f')

    def filter_axis(f):
        f=f*weight
        a=map_coordinates(gaussian_filter(f,.53),[z,x],order=1)
        b=map_coordinates(gaussian_filter(f,1.58),[z,x],order=1)
        return a+(b-a)*mix
    return np.stack([filter_axis(east),filter_axis(south)],axis=-1).astype('<f4')


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("cache",type=Path)
    parser.add_argument("resorts",nargs="*")
    args=parser.parse_args()
    # Check both the east/south convention and the sign of the inversion.
    # A wave along the light has nearly full contrast, one at 90 degrees
    # carries no information.
    wave=np.sin(np.arange(64)*np.pi/4).astype('f')
    for a,s in [(90,wave[None,:]),(180,wave[:,None])]:
        u,v=invert(np.broadcast_to(s,(64,64)),a)
        assert np.mean(abs((u if a==90 else v)-s))<.14
        assert np.max(abs(v if a==90 else u))<1e-5
    for name in args.resorts or SOURCES:
        slopes=normals(args.cache,name)
        assert np.isfinite(slopes).all() and abs(slopes).max()<.75
        slopes.tofile(args.cache/name/'micro_slope.bin')
        print(name, 'filtered slopes',np.round(np.percentile(
            np.abs(slopes[350:930,350:930]),[50,90,98,99.9,100]),4),flush=True)
