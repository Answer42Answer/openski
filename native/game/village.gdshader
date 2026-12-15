shader_type spatial;
varying vec3 size;
varying vec3 local;
varying float roof;
varying float tint;
void vertex(){
	size=vec3(length(MODEL_MATRIX[0].xyz),length(MODEL_MATRIX[1].xyz),length(MODEL_MATRIX[2].xyz));
	local=(VERTEX+.5)*size;
	roof=NORMAL.y;
	tint=fract(MODEL_MATRIX[3].x*.543);
}
void fragment(){
	vec3 plaster=mix(vec3(.26,.15,.096),vec3(.53,.49,.46),tint);
	float horizontal=local.x+local.z;
	vec2 cell=fract(vec2(horizontal*.293,(size.y-local.y)*.296));
	float pane=step(.34,cell.y)*step(cell.y,.85)*step(.23,cell.x)*step(cell.x,.81);
	vec3 paint=mix(plaster,vec3(.07,.127,.179),pane);
	paint*=1.-.28*step(cell.y,.066);
	paint=mix(paint,plaster*.31,1.-step(1.07,local.y));
	ALBEDO=mix(paint,vec3(.8,.86,.95),max(step(.5,roof),step(size.y-.41,local.y)));
	ROUGHNESS=.8;
}
