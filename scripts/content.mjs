import fs from 'node:fs'
import {validateSet} from '../src/core/exam.js'
if (process.argv[2]==='--bundle') {
  const core=fs.readFileSync('src/core/exam.js','utf8').replace(/^export /gm,'')
  fs.mkdirSync('.private',{recursive:true})
  fs.writeFileSync('.private/Rescue.gs',core+'\n'+fs.readFileSync('google-apps-script/PuzzleApproval.gs','utf8'))
} else {
  const set=validateSet(JSON.parse(fs.readFileSync(process.argv[2],'utf8')))
  fs.mkdirSync('.private',{recursive:true})
  fs.writeFileSync('.private/'+set.version+'.json',JSON.stringify(set),{mode:0o600,flag:'wx'})
  console.log('Validated three quests. Import the private single-line file from .private into a new Sets row.')
}
