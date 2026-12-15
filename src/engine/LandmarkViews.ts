// Survey-aligned targets [x,z,height above DEM] and oblique eye offsets [east,up,south].
export type LandmarkView = [key:string,name:string,x:number,z:number,h:number,dx:number,dy:number,dz:number];
export const landmarkViews:Record<string,LandmarkView[]> = {
  jl_beidahu:[
    ['hall','北大湖雪具大厅',-282,-712,8,-3,6,50],
    ['club','Club Med 度假村',-267,-916,14,19,52,129],
    ['hotel','北美时光酒店',-705,-864,17,-55,32,92],
    ['inn','北大湖假日酒店',-688,-744,17,104,35,31],
    ['lift','G 索与大 G 下站',-365,-624,6,-20,16,58],
    ['summit','G 索山顶咖啡（示意）',-1069,1328,5,2,13,-39],
  ],
  jl_songhuahu:[
    ['hall','松花湖雪具大厅',454,-1155,8,-19,10,43],
    ['hotel','西武王子大饭店',575,-1188,11,-16,35,123],
    ['lift','A 索下站',483,-1104,6,13,11,38],
    ['summit','吉林 ONE 山顶餐厅',403,1284,7,-37,25,-54],
    ['stage','森之舞台',719,1307,5,29,4,-6],
  ],
};
