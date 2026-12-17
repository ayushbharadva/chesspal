import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { format } from 'prettier';

import { gameStatus, isDrillPosition, readPosition } from '../../src/chess';
import { type WonPosition } from '../../src/content/types';

const depth = 20;
/** The player must be at least this far ahead, in centipawns (hundredths of a pawn). */
const minimumScoreCp = 600;
/** A mate this short is a puzzle, not a position to finish. */
const shortestMate = 4;
const MATE = 100_000;
const file = resolve('content/won-positions.json');

const engine = spawn(
  process.execPath,
  [resolve('node_modules/stockfish/bin/stockfish-19-lite-single.js')],
  { stdio: ['pipe', 'pipe', 'inherit'] },
);
let buffer = '';
const pending: string[] = [];
let notify: (() => void) | undefined;
let failure: Error | undefined;
engine.stdout.on('data', (chunk: Buffer) => {
  buffer += chunk.toString();
  const lines = buffer.split('\n');
  buffer = lines.pop() ?? '';
  pending.push(...lines.map((line) => line.trim()));
  notify?.();
});
engine.on('error', (error) => {
  failure = error;
  notify?.();
});
engine.on('exit', (code) => {
  failure = new Error(`Stockfish exited before verification finished (${code})`);
  notify?.();
});
const timeout = setTimeout(() => {
  failure = new Error('Won position verification exceeded twenty minutes');
  engine.kill();
  notify?.();
}, 1_200_000);

async function until(predicate: (line: string) => boolean) {
  const received: string[] = [];
  while (true) {
    while (pending.length) {
      const line = pending.shift()!;
      received.push(line);
      if (predicate(line)) return received;
    }
    if (failure) throw failure;
    await new Promise<void>((done) => {
      notify = done;
    });
    notify = undefined;
  }
}

/** The side to move's score, and the length of a forced mate when there is one. */
async function analyse(fen: string) {
  engine.stdin.write('setoption name Clear Hash\nisready\n');
  await until((line) => line === 'readyok');
  engine.stdin.write(`position fen ${fen}\ngo depth ${depth}\n`);
  const lines = await until((line) => line.startsWith('bestmove '));
  const scoreLine = lines
    .filter(
      (line) => /\bscore (cp|mate) -?\d+/.test(line) && !/\b(lowerbound|upperbound)\b/.test(line),
    )
    .at(-1);
  if (!scoreLine) throw new Error(`No score: ${fen}`);
  const [, kind, value] = scoreLine.match(/\bscore (cp|mate) (-?\d+)/)!;
  const number = Number(value);
  return kind === 'cp'
    ? { scoreCp: number, mateIn: null }
    : { scoreCp: Math.sign(number) * (MATE - Math.abs(number)), mateIn: number };
}

function checkRules(position: WonPosition) {
  if (isDrillPosition(position.fen)) throw new Error(`${position.id}: both kings are needed`);
  readPosition(position.fen);
  if (gameStatus([], position.fen).reason) throw new Error(`${position.id}: the game is over`);
}

async function main() {
  engine.stdin.write('uci\n');
  await until((line) => line === 'uciok');
  engine.stdin.write('setoption name Hash value 16\nsetoption name Threads value 1\nisready\n');
  await until((line) => line === 'readyok');
  const positions: WonPosition[] = JSON.parse(readFileSync(file, 'utf8'));
  const problems: string[] = [];
  for (const position of positions) {
    checkRules(position);
    const { scoreCp, mateIn } = await analyse(position.fen);
    console.log(`${position.id}: ${mateIn === null ? `${scoreCp}cp` : `mate in ${mateIn}`}`);
    if (scoreCp < minimumScoreCp) problems.push(`${position.id} is only ${scoreCp}cp`);
    else if (mateIn !== null && mateIn < shortestMate)
      problems.push(`${position.id} is mate in ${mateIn}`);
    position.verification = {
      engine: 'Stockfish 19 Lite',
      depth,
      checkedAt: new Date().toISOString(),
      scoreCp,
    };
  }
  if (problems.length) throw new Error(problems.join('\n'));
  if (!process.argv.includes('--check'))
    writeFileSync(
      file,
      await format(JSON.stringify(positions), {
        parser: 'json',
        ...(JSON.parse(readFileSync(resolve('.prettierrc'), 'utf8')) as object),
      }),
    );
  console.log(
    `Verified ${positions.length} won positions at depth ${depth}, at least ${minimumScoreCp}cp.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(timeout);
    engine.stdin.write('quit\n');
    engine.kill();
  });
