// Public synthetic training content. Only the isolated practice adapter imports this.
export const practice = {
  version:'valley-01', title:'Valley Railway', seconds:360,
  quests:[
    {site:1, mode:'auto', pass:100, prompt:'Decode the signal',
      fields:[{id:'signal',type:'mcq',label:'A signal flashes every 6 seconds. How many flashes occur in a minute if the first is at 6 seconds?',
        options:['6 flashes','10 flashes','12 flashes','60 flashes'],correct:'10 flashes'}]},
    {site:2, mode:'auto', pass:100, prompt:'Refill the water tower',
      fields:[{id:'water',type:'number',label:'The tower holds 240 litres. A train uses 25% of that water. How many litres remain?',unit:'litres',correct:180}]},
    {site:3, mode:'auto', pass:100, prompt:'Find the safe route',
      fields:[{id:'speed',type:'mcq',label:'A train travels 90 km in 1.5 hours. What is its average speed?',
        options:['45 km/h','60 km/h','75 km/h','135 km/h'],correct:'60 km/h'}]}
  ]
}
