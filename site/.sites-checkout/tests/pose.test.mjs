import assert from 'node:assert/strict';
import {angleForArm} from '../public/lib/pose.mjs';
const image=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));const world=Array.from({length:33},()=>({x:0,y:0,z:0}));
world[12]={x:1,y:0,z:0};world[16]={x:0,y:0,z:1};assert.equal(angleForArm(image,world,'right'),90);
image[14].visibility=.2;assert.equal(angleForArm(image,world,'right'),null);image[14].visibility=1;
image[12].x=2;assert.equal(angleForArm(image,world,'right'),null);image[12].x=.5;
world[12].x=0;assert.equal(angleForArm(image,world,'right'),null);
console.log('PASS: 3D geometry, visibility, frame bounds, and zero-length safeguards.');
