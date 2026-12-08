/*
 * Ludo rules engine — pure logic, usable from Node (server) and browser (client).
 * Standard rules:
 *  - roll a 6 to release a pawn from the yard
 *  - landing on an opponent captures it (not on safe cells)
 *  - 2+ pawns of one color form a block opponents cannot pass
 *  - exact roll needed to reach the final home cell
 *  - three 6s in a row forfeits the turn
 *  - first player to get all 4 pawns home wins
 *
 * Board model: a 60-cell square ring. For k players (2..6) the k start cells
 * are evenly spaced (60/k apart), so every player travels the same distance:
 * 50 ring cells + 6 home cells (last one = center) = 57 positions (0..55).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Ludo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RING = 60;
  const RING_TRAVEL = 50;              // progress 0..49 are ring cells
  const HOME_CELLS = 6;                // progress 50..55, 55 = center (finish)
  const FINISH = RING_TRAVEL + HOME_CELLS - 1; // 55
  const YARD = -1;
  const PAWNS = 4;
  const ROLL_MS = 30000;
  const MOVE_MS = 20000;
  const COLORS = ['red', 'blue', 'green', 'yellow', 'orange', 'purple'];

  function startCellFor(k, seatIdx) {
    return Math.round((seatIdx * RING) / k) % RING;
  }
  function entryCellFor(k, seatIdx) {
    return (startCellFor(k, seatIdx) + RING_TRAVEL - 1) % RING;
  }
  function safeCellsFor(k) {
    const set = new Set();
    for (let i = 0; i < k; i++) {
      set.add(startCellFor(k, i));
      set.add(entryCellFor(k, i));
    }
    return Array.from(set);
  }
  function ringCellOf(starts, color, prog) {
    return (starts[color] + prog) % RING;
  }

  function createGame(seats) {
    const k = seats.length;
    if (k < 2 || k > 6) throw new Error('2-6 players required');
    const starts = {}, entries = {};
    seats.forEach((s, i) => {
      starts[s.color] = startCellFor(k, i);
      entries[s.color] = entryCellFor(k, i);
    });
    const order = seats.map(s => s.color);
    const pawns = {};
    order.forEach(c => { pawns[c] = [YARD, YARD, YARD, YARD]; });
    return {
      seq: 0,
      phase: 'playing',
      k,
      players: seats.map(s => ({ id: s.id, name: s.name, color: s.color })),
      order,
      turnIdx: 0,
      dice: null,
      awaiting: 'roll',       // 'roll' | 'move'
      sixes: 0,
      pawns,
      starts,
      entries,
      safe: safeCellsFor(k),
      winner: null,
      lastAction: null,
      deadline: Date.now() + ROLL_MS
    };
  }

  // cell -> [{color,count}] occupancy of ring cells only
  function occupancy(game) {
    const map = new Map();
    for (const color of game.order) {
      const list = game.pawns[color];
      for (let i = 0; i < PAWNS; i++) {
        const prog = list[i];
        if (prog >= 0 && prog <= RING_TRAVEL - 1) {
          const cell = ringCellOf(game.starts, color, prog);
          if (!map.has(cell)) map.set(cell, []);
          const arr = map.get(cell);
          const found = arr.find(x => x.color === color);
          if (found) found.count++;
          else arr.push({ color, count: 1 });
        }
      }
    }
    return map;
  }

  function opponentBlock(occ, cell, myColor) {
    const arr = occ.get(cell);
    if (!arr) return false;
    return arr.some(x => x.color !== myColor && x.count >= 2);
  }

  function canMove(game, color, pawnIdx, dice, occ) {
    const prog = game.pawns[color][pawnIdx];
    if (prog === FINISH) return false;
    if (prog === YARD) return dice === 6;       // release: start cell is yours, always allowed
    const target = prog + dice;
    if (target > FINISH) return false;          // exact roll to finish
    occ = occ || occupancy(game);
    // passing through ring cells prog+1 .. target-1
    for (let p = prog + 1; p < target; p++) {
      if (p > RING_TRAVEL - 1) break;           // home column is private
      const cell = ringCellOf(game.starts, color, p);
      if (opponentBlock(occ, cell, color)) return false;
    }
    // landing cell (only matters while still on the ring)
    if (target <= RING_TRAVEL - 1) {
      const cell = ringCellOf(game.starts, color, target);
      if (opponentBlock(occ, cell, color)) return false;
    }
    return true;
  }

  function legalPawns(game, color, dice) {
    if (game.phase !== 'playing') return [];
    const occ = occupancy(game);
    const out = [];
    for (let i = 0; i < PAWNS; i++) if (canMove(game, color, i, dice, occ)) out.push(i);
    return out;
  }

  function opponentsAt(game, color, cell) {
    // opponent pawns standing on a ring cell (for capture scoring)
    let n = 0;
    for (const c of game.order) {
      if (c === color) continue;
      for (const prog of game.pawns[c]) {
        if (prog >= 0 && prog <= RING_TRAVEL - 1 && ringCellOf(game.starts, c, prog) === cell) n++;
      }
    }
    return n;
  }

  function endTurn(game) {
    game.turnIdx = (game.turnIdx + 1) % game.order.length;
    game.dice = null;
    game.awaiting = 'roll';
    game.sixes = 0;
    game.deadline = Date.now() + ROLL_MS;
  }

  function applyRoll(game, color) {
    if (game.phase !== 'playing') return { error: 'Game over' };
    if (game.order[game.turnIdx] !== color) return { error: 'Not your turn' };
    if (game.awaiting !== 'roll') return { error: 'Roll already made' };

    const dice = 1 + Math.floor(Math.random() * 6);
    game.dice = dice;
    game.seq++;

    if (dice === 6) {
      game.sixes++;
      if (game.sixes >= 3) {
        // three 6s in a row: turn forfeited
        game.sixes = 0;
        game.lastAction = { seq: game.seq, type: 'three-six', color, dice };
        endTurn(game);
        return { dice, forfeit: true, legal: [] };
      }
    } else {
      game.sixes = 0;
    }

    const legal = legalPawns(game, color, dice);
    if (legal.length === 0) {
      game.lastAction = { seq: game.seq, type: 'roll', color, dice, legal: [] };
      if (dice === 6) {
        // rolled a 6 but nothing to do -> extra roll anyway
        game.awaiting = 'roll';
        game.deadline = Date.now() + ROLL_MS;
        return { dice, legal: [], extra: true };
      }
      endTurn(game);
      return { dice, legal: [], passed: true };
    }
    game.awaiting = 'move';
    game.deadline = Date.now() + MOVE_MS;
    game.lastAction = { seq: game.seq, type: 'roll', color, dice, legal };
    return { dice, legal };
  }

  function applyMove(game, color, pawnIdx) {
    if (game.phase !== 'playing') return { error: 'Game over' };
    if (game.order[game.turnIdx] !== color) return { error: 'Not your turn' };
    if (game.awaiting !== 'move') return { error: 'Roll first' };
    const legal = legalPawns(game, color, game.dice);
    if (!legal.includes(pawnIdx)) return { error: 'Illegal move' };

    const dice = game.dice;
    const from = game.pawns[color][pawnIdx];
    const released = from === YARD;
    const target = released ? 0 : from + dice;
    game.pawns[color][pawnIdx] = target;

    const captured = [];
    if (target <= RING_TRAVEL - 1) {
      const cell = ringCellOf(game.starts, color, target);
      if (!game.safe.includes(cell)) {
        for (const c of game.order) {
          if (c === color) continue;
          for (let j = 0; j < PAWNS; j++) {
            const pr = game.pawns[c][j];
            if (pr >= 0 && pr <= RING_TRAVEL - 1 && ringCellOf(game.starts, c, pr) === cell) {
              game.pawns[c][j] = YARD;
              captured.push({ color: c, pawn: j });
            }
          }
        }
      }
    }

    game.seq++;
    game.lastAction = {
      seq: game.seq, type: 'move', color, pawn: pawnIdx,
      from, to: target, released, captured, dice
    };

    if (game.pawns[color].every(p => p === FINISH)) {
      game.phase = 'over';
      game.winner = color;
      game.awaiting = 'done';
      game.deadline = 0;
      return { ok: true, won: true, captured };
    }

    if (dice === 6) {
      game.awaiting = 'roll';
      game.deadline = Date.now() + ROLL_MS;
    } else {
      endTurn(game);
    }
    return { ok: true, captured };
  }

  // pick the "best" legal pawn for auto-play (server turn timer)
  function chooseAutoMove(game, color, legal) {
    const dice = game.dice;
    let best = legal[0], bestScore = -Infinity;
    for (const idx of legal) {
      const prog = game.pawns[color][idx];
      const target = prog === YARD ? 0 : prog + dice;
      let score = target;
      if (prog === YARD) score += 40;
      if (target === FINISH) score += 200;
      if (target <= RING_TRAVEL - 1) {
        const cell = ringCellOf(game.starts, color, target);
        if (!game.safe.includes(cell)) score += opponentsAt(game, color, cell) * 100;
      }
      if (score > bestScore) { bestScore = score; best = idx; }
    }
    return best;
  }

  return {
    RING, RING_TRAVEL, HOME_CELLS, FINISH, YARD, PAWNS, COLORS,
    ROLL_MS, MOVE_MS,
    startCellFor, entryCellFor, safeCellsFor,
    createGame, occupancy, canMove, legalPawns,
    applyRoll, applyMove, chooseAutoMove
  };
});
