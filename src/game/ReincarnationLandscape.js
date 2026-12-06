const ORIGINAL_ROADS = [
  [[-28,25],[-24,-16]],
  [[-24,-3],[18,-10],[51,24]],
];

const climates = [
  {
    id:'glacier', name:'霜河冻境', sky:'#8eb1c6', sun:'#e1f4ff', fog:.014,
    soil:['#668f9e','#aec8cb'], trail:'#b6c9cc', floor:'#819fab',
    rock:'#526e81', accent:'#72d3e2', flora:'#bedddb', map:'#648fa0',
    deep:'#102740', shallows:'#407d96',
    trees:['Pine_2','Pine_2','Pine_2','DeadTree_2'],
    undergrowth:['Grass_Common_Short','Fern_1','Bush_Common','Pebble_Round_1'],
    landmarks:[[-32,12,2.25], [16,-14,2.25], [54,16,2.6]],
    turns:[[-23,16],[-24,3],[-16,-7],[23,-5],[49,16]],
  },
  {
    id:'ember', name:'绯叶余烬', sky:'#b79991', sun:'#ffcf98', fog:.012,
    soil:['#79514b','#a76d53'], trail:'#b99b82', floor:'#7e665a',
    rock:'#55454d', accent:'#e3915d', flora:'#d27d4d', map:'#967159',
    deep:'#37232c', shallows:'#79544d',
    trees:['CommonTree_3','TwistedTree_2','CommonTree_5','DeadTree_2'],
    undergrowth:['Grass_Common_Short','Bush_Common','Flower_3_Group','Mushroom_Common'],
    landmarks:[[-25,13,2.3], [20,-4,2.35], [47,22,2.6]],
    turns:[[-34,17],[-35,4],[-11,1],[17,-16],[54,18]],
  },
  {
    id:'tide', name:'沉碧潮汐', sky:'#78a8a3', sun:'#e8f4d1', fog:.019,
    soil:['#41665c','#6a9185'], trail:'#a1b4a2', floor:'#566e71',
    rock:'#455f61', accent:'#79bfad', flora:'#78ac7d', map:'#588e7c',
    deep:'#092e3c', shallows:'#367c75',
    trees:['TwistedTree_2','DeadTree_2','CommonTree_1','TwistedTree_2'],
    undergrowth:['Fern_1','Plant_1','Flower_4_Group','Grass_Common_Short'],
    landmarks:[[-31,16,2.65], [11,-9,2.0], [56,20,2.5]],
    turns:[[-23,17],[-22,4],[-15,0],[23,-13],[48,15]],
  },
  {
    id:'astral', name:'玄夜星坠', sky:'#8585ad', sun:'#ede0ff', fog:.013,
    soil:['#464861','#777b9b'], trail:'#a2a1bd', floor:'#686783',
    rock:'#3c3e5c', accent:'#ae98ea', flora:'#a9a3d4', map:'#6b6998',
    deep:'#151a3d', shallows:'#474871',
    trees:['DeadTree_2','Pine_2','DeadTree_2','TwistedTree_2'],
    undergrowth:['Bush_Common','Pebble_Round_1','Flower_4_Group','Mushroom_Common'],
    landmarks:[[-28,12,2.7], [23,-9,2.35], [53,15,2.5]],
    turns:[[-34,15],[-32,4],[-14,2],[15,-15],[46,19]],
  },
];

export function landscapeRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(1664525,value)+1013904223) >>> 0;
    return value/4294967296;
  };
}

/** Only the existing save's reincarnation count determines the layout. */
export function reincarnationLandscape(cycle) {
  if (!Number.isSafeInteger(cycle) || cycle<=0) {
    return {id:'original',name:'',index:0,seed:8842,roads:ORIGINAL_ROADS,landmarks:[]};
  }
  const index = (cycle-1)%climates.length;
  const climate = climates[index];
  const lap = Math.floor((cycle-1)/climates.length);
  const layout = climates[(index+lap)%climates.length];
  const seed = (Math.imul(cycle>>>0,73856093)^Math.imul(Math.floor(cycle/4294967296),19349663)^0x9e3779b9)>>>0;
  const random = landscapeRandom(seed);
  const jitter = () => lap ? (random()-.5)*1.7 : 0;
  const landmarks = layout.landmarks.map(([x,z,r])=>({x:x+jitter(),z:z+jitter(),r}));
  const [a,b,c,d,e] = layout.turns.map(([x,z])=>[x+jitter(),z+jitter()]);
  const roads = [
    [[-28,25],a,b,[-24,-16]],
    [[-24,-3],c,[-4,-4],[4,-7],d,[31,2],[42,14],e,[53,29]],
  ];
  return {...climate,index:index+1,seed,roads,landmarks};
}

export function landscapeSegments(landscape) {
  return landscape.roads.flatMap(road => road.slice(1).map(([x,z],i)=>[...road[i],x,z]));
}
