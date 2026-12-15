shader_type sky;
uniform sampler2D winter: source_color, filter_linear_mipmap, repeat_enable;
void sky(){
	float h=max(0.,EYEDIR.y);
	vec2 uv=vec2(SKY_COORDS.x,.352-asin(h)*.22);
	vec3 color=textureLod(winter,uv,0.).rgb;
	vec3 sky=mix(vec3(.245,.364,.582),vec3(.02,.052,.167),smoothstep(.01,.36,h));
	vec3 clouds=textureLod(winter,vec2(uv.x+.42,.349-min(h,.75)*.36),0.).rgb;
	float wisps=smoothstep(.12,.55,clouds.r);
	COLOR=mix(sky,color,.45)+vec3(.25,.25,.26)*wisps*smoothstep(.01,.13,h)+vec3(.12,.13,.15)*(1.-smoothstep(.0,.16,h));
}
