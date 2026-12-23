// Build the single Apps Script file with npm run sheets. Use a NEW staging workbook.
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Save Salman')
    .addItem('Initialize empty staging workbook','initializeRescue')
    .addItem('Activate selected question set','activateSelected')
    .addItem('Approve selected response','approveSelected')
    .addItem('Return selected response','rejectSelected').addToUi()
}
function initializeRescue() {
  const book = SpreadsheetApp.getActive()
  const props = PropertiesService.getScriptProperties()
  if (props.getProperty('BOOK_ID') || book.getSheets().length !== 1 || book.getSheets()[0].getLastRow()) throw Error('Use a new empty workbook')
  book.getSheets()[0].setName('Sets').appendRow(['Private JSON','Published version','Immutable snapshot'])
  book.insertSheet('Responses').appendRow(['Session','Expires','Version row','Run','Signal','Tower','Depot','Status','Examiner feedback'])
  props.setProperty('BOOK_ID',book.getId())
}
function locked_(callback) {
  const lock = LockService.getScriptLock()
  lock.waitLock(5000)
  try {return callback()} finally {SpreadsheetApp.flush();lock.releaseLock()}
}
function activateSelected() {
  const sheet=SpreadsheetApp.getActiveSheet(), row=sheet.getActiveCell().getRow()
  if (sheet.getName()!=='Sets' || row<2) throw Error('Select a set')
  locked_(()=>{
    const [raw,version,snapshot]=sheet.getRange(row,1,1,3).getValues()[0]
    const set=validateSet(JSON.parse(snapshot || raw))
    if (!version) {
      const existing=sheet.getRange(2,2,sheet.getLastRow()-1,1).getValues().flat()
      if (existing.includes(set.version)) throw Error('Version already exists')
      sheet.getRange(row,2,1,2).setValues([[set.version,JSON.stringify(set)]])
    } else if (!snapshot || version!==set.version) throw Error('Damaged version')
    PropertiesService.getScriptProperties().setProperty('ACTIVE_ROW',String(row))
  })
}
function loadSet_(book,row) {
  return validateSet(JSON.parse(book.getSheetByName('Sets').getRange(row,3).getValue()))
}
function saveRun_(sheet,row,values,s) {
  values[3]=JSON.stringify(s)
  values[7]=s.phase
  values[8]=''
  sheet.getRange(row,1,1,9).setValues([values])
}
function approveSelected(){ review_('approve') }
function rejectSelected(){ review_('reject') }
function review_(type) {
  const sheet=SpreadsheetApp.getActiveSheet(),row=sheet.getActiveCell().getRow()
  if (sheet.getName()!=='Responses'||row<2) throw Error('Select a response')
  const expected=sheet.getRange(row,4).getValue()
  locked_(()=>{
    const values=sheet.getRange(row,1,1,9).getValues()[0]
    const s=JSON.parse(values[3])
    if (expected!==values[3] || s.phase!=='review' || Date.now()>=values[1]) throw Error('Review no longer current')
    const set=loadSet_(sheet.getParent(),values[2])
    saveRun_(sheet,row,values,transition(s,set,{type,id:s.id,revision:s.revision,feedback:values[8]},Date.now(),true))
  })
}
function doPost(e) {
  const json = data => ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON)
  try {
    const props=PropertiesService.getScriptProperties(), request=JSON.parse(e.postData.contents)
    if (!request.secret || request.secret!==props.getProperty('RESCUE_SECRET')) return json({ok:false})
    const {event,token,nonce}=request
    const book=SpreadsheetApp.openById(props.getProperty('BOOK_ID')), sheet=book.getSheetByName('Responses')
    return json(locked_(()=>{
      const now=Date.now()
      if (event.type==='start') {
        const versionRow=Number(props.getProperty('ACTIVE_ROW'))
        const set=loadSet_(book,versionRow), run=newRun(set,now,Utilities.getUuid()), row=sheet.getLastRow()+1
        saveRun_(sheet,row,[nonce,now+28800000,versionRow,'','','','','',''],run)
        return {ok:true,row,now,run,set:publicSet(set)}
      }
      const [index,key]=token.split('.'),row=Number(index)
      if (row<2 || row>sheet.getLastRow()) return {ok:false,expired:true}
      const values=sheet.getRange(row,1,1,9).getValues()[0]
      if (values[0]!==key || now>=values[1]) return {ok:false,expired:true}
      const set=loadSet_(book,values[2]), old=JSON.parse(values[3])
      const run=transition(old,set,event,now)
      if (run.revision!==old.revision) {
        if (event.type==='submit' && run.attempts>old.attempts) values[4+old.keys]=JSON.stringify(event.answers)
        saveRun_(sheet,row,values,run)
      }
      return {ok:true,now,run,set:publicSet(set)}
    }))
  } catch {return json({ok:false})}
}
