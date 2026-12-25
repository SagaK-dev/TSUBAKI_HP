import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import http from 'node:http';

test('preview confines encoded traversal and symlinks to dist', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'tsubaki-preview-'));
  const dist = path.join(root, 'dist'), sibling = path.join(root, 'dist-private');
  await mkdir(dist); await mkdir(sibling);
  await writeFile(path.join(dist,'index.html'),'public');
  await writeFile(path.join(dist,'404.html'),'not found');
  await writeFile(path.join(sibling,'test.txt'),'private fixture');
  await symlink(path.join(sibling,'test.txt'),path.join(dist,'link.txt'));
  const reservation = http.createServer();
  await new Promise((resolve,reject)=>{reservation.once('error',reject); reservation.listen(0,'127.0.0.1',resolve);});
  const port=reservation.address().port;
  await new Promise(resolve=>reservation.close(resolve));
  const server=spawn(process.execPath,[fileURLToPath(new URL('../serve.mjs',import.meta.url))],{cwd:root,env:{...process.env,PORT:String(port),SITE_BASE_PATH:''},stdio:['ignore','pipe','pipe']});
  t.after(async()=>{server.kill();await new Promise(resolve=>server.exitCode!==null?resolve():server.once('exit',resolve));await rm(root,{recursive:true,force:true});});
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(new Error('server exited '+code)));});
  const get=async (url)=>{const result=await fetch('http://127.0.0.1:'+port+url);return [result.status,await result.text()];};
  assert.deepEqual(await get('/'),[200,'public']);
  assert.deepEqual(await get('/..%2Fdist-private/test.txt'),[404,'not found']);
  assert.deepEqual(await get('/link.txt'),[404,'not found']);
});
