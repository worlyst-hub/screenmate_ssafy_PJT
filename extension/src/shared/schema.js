/**
 * @typedef {{id:string,type:'heading',level:number,text:string}|{id:string,type:'paragraph',text:string}|{id:string,type:'list',items:string[]}|{id:string,type:'image',alt:string}|{id:string,type:'table',rows:string[][]}} PageBlock
 * @typedef {{id:string,no:number,kind:'link'|'button',label:string}} PageAction
 * @typedef {{id:string,kind:string,label:string,submit_id?:string,sensitive?:boolean}} PageInput
 * @typedef {{url:string,title:string,content_hash:string,captured_at:string,blocks:PageBlock[],actions:PageAction[],inputs:PageInput[],nav:{id:string,label:string}[]}} PageModel
 * @typedef {{action:'OPEN',target:string}|{action:'SEARCH',input:string,query:string}|{action:'SCROLL',direction:'down'|'up'}|{action:'BACK'}|{action:'READ',target:string}|{action:'SUMMARIZE'}|{action:'ZOOM',direction:'in'|'out'}|{action:'MODE',value:'easy'|'badge'|'off'}|{action:'HELP'}|{action:'UNKNOWN',reply:string}} Command
 */

export const COMMAND_ACTIONS = Object.freeze(['OPEN', 'SEARCH', 'SCROLL', 'BACK', 'READ', 'SUMMARIZE', 'ZOOM', 'MODE', 'HELP', 'UNKNOWN']);

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = value => typeof value === 'string';
const strings = value => Array.isArray(value) && value.every(string);
const check = (errors, path, valid) => { if (!valid) errors.push(path); };

/** @param {unknown} obj @returns {{ok:boolean,errors:string[]}} */
export function validatePageModel(obj) {
  const errors = [];
  if (!object(obj)) return { ok: false, errors: ['PageModel'] };
  for (const key of ['url', 'title', 'content_hash', 'captured_at']) check(errors, key, string(obj[key]));
  check(errors, 'blocks', Array.isArray(obj.blocks));
  check(errors, 'actions', Array.isArray(obj.actions));
  check(errors, 'inputs', Array.isArray(obj.inputs));
  check(errors, 'nav', Array.isArray(obj.nav));
  if (Array.isArray(obj.blocks)) obj.blocks.forEach((block, i) => {
    const path = `blocks[${i}]`;
    if (!object(block)) return errors.push(path);
    check(errors, `${path}.id`, string(block.id));
    check(errors, `${path}.type`, ['heading', 'paragraph', 'list', 'image', 'table'].includes(block.type));
    if (block.type === 'heading') {
      check(errors, `${path}.level`, Number.isInteger(block.level));
      check(errors, `${path}.text`, string(block.text));
    } else if (block.type === 'paragraph') check(errors, `${path}.text`, string(block.text));
    else if (block.type === 'list') check(errors, `${path}.items`, strings(block.items));
    else if (block.type === 'image') check(errors, `${path}.alt`, string(block.alt));
    else if (block.type === 'table') check(errors, `${path}.rows`, Array.isArray(block.rows) && block.rows.every(strings));
  });
  if (Array.isArray(obj.actions)) obj.actions.forEach((action, i) => {
    const path = `actions[${i}]`;
    if (!object(action)) return errors.push(path);
    check(errors, `${path}.id`, string(action.id));
    check(errors, `${path}.no`, Number.isInteger(action.no) && action.no === i + 1);
    check(errors, `${path}.kind`, ['link', 'button'].includes(action.kind));
    check(errors, `${path}.label`, string(action.label));
  });
  if (Array.isArray(obj.inputs)) obj.inputs.forEach((input, i) => {
    const path = `inputs[${i}]`;
    if (!object(input)) return errors.push(path);
    for (const key of ['id', 'kind', 'label']) check(errors, `${path}.${key}`, string(input[key]));
    if ('submit_id' in input) check(errors, `${path}.submit_id`, string(input.submit_id));
    if ('sensitive' in input) check(errors, `${path}.sensitive`, typeof input.sensitive === 'boolean');
  });
  if (Array.isArray(obj.nav)) obj.nav.forEach((item, i) => {
    const path = `nav[${i}]`;
    if (!object(item)) return errors.push(path);
    check(errors, `${path}.id`, string(item.id));
    check(errors, `${path}.label`, string(item.label));
  });
  return { ok: errors.length === 0, errors };
}

/** @param {unknown} obj @returns {{ok:boolean,errors:string[]}} */
export function validateCommand(obj) {
  const errors = [];
  if (!object(obj)) return { ok: false, errors: ['Command'] };
  check(errors, 'action', COMMAND_ACTIONS.includes(obj.action));
  const fields = {
    OPEN: ['target'], SEARCH: ['input', 'query'], READ: ['target'], UNKNOWN: ['reply'],
  };
  for (const key of fields[obj.action] ?? []) check(errors, key, string(obj[key]));
  if (obj.action === 'SCROLL') check(errors, 'direction', ['up', 'down'].includes(obj.direction));
  if (obj.action === 'ZOOM') check(errors, 'direction', ['in', 'out'].includes(obj.direction));
  if (obj.action === 'MODE') check(errors, 'value', ['easy', 'badge', 'off'].includes(obj.value));
  return { ok: errors.length === 0, errors };
}
