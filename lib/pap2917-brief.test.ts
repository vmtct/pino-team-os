import test from "node:test";
import assert from "node:assert/strict";
import {brief} from "./pap2917-brief";
test("PAP-2917 Mission Pathway displays only authored goals and checklist text",()=>{
 const item={text:"Sketch",checked:true};
 const data=brief({title:"Pilot",sections:{objective:[{kind:"paragraph",content:"Compare"}],guide:[{kind:"toggle",content:"open",children:[{kind:"checklist",items:[item,item]}]}]}});
 assert.deepEqual(data,{goal:"Compare",items:["Sketch"]});
 assert.equal(item.checked,true);
 assert.deepEqual(brief({title:"No content",sections:{}}),{goal:"",items:[]});
});
