import * as THREE from 'three';

// Сетка навигации A* (покрывает особняк и весь участок: x = -15..+15, z = -12..+24)
const GRID_STEP = 0.6;
const MIN_X = -15;
const MAX_X = 15;
const MIN_Z = -12;
const MAX_Z = 24;
const COLS = Math.ceil((MAX_X - MIN_X) / GRID_STEP);
const ROWS = Math.ceil((MAX_Z - MIN_Z) / GRID_STEP);

function worldToGrid(x, z) {
  const col = Math.max(0, Math.min(COLS - 1, Math.floor((x - MIN_X) / GRID_STEP)));
  const row = Math.max(0, Math.min(ROWS - 1, Math.floor((z - MIN_Z) / GRID_STEP)));
  return { col, row };
}

function gridToWorld(col, row) {
  return new THREE.Vector3(
    MIN_X + (col + 0.5) * GRID_STEP,
    0,
    MIN_Z + (row + 0.5) * GRID_STEP
  );
}

function isCellBlocked(col, row, wallsColliders) {
  const pos = gridToWorld(col, row);
  const testBox = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(pos.x, 1.0, pos.z),
    new THREE.Vector3(0.52, 1.6, 0.52)
  );
  for (const w of wallsColliders) {
    if (!w.isEmpty() && w.intersectsBox(testBox)) return true;
  }
  return false;
}

// Поиск пути A* (возвращает массив точек Vector3 от startPos до targetPos в обход всех стен!)
export function findPathAStar(startPos, targetPos, wallsColliders) {
  const start = worldToGrid(startPos.x, startPos.z);
  const goal = worldToGrid(targetPos.x, targetPos.z);

  if (start.col === goal.col && start.row === goal.row) {
    return new Array(targetPos.clone());
  }

  const openList = new Array();
  const closedSet = new Set();
  const cameFrom = new Map();
  const gScore = new Map();

  const key = (c, r) => `${c},${r}`;
  const startKey = key(start.col, start.row);
  gScore.set(startKey, 0);
  openList.push({
    col: start.col,
    row: start.row,
    f: Math.hypot(goal.col - start.col, goal.row - start.row)
  });

  const dirs = new Array(
    new Array(1, 0, 1), new Array(-1, 0, 1), new Array(0, 1, 1), new Array(0, -1, 1),
    new Array(1, 1, 1.41), new Array(-1, 1, 1.41), new Array(1, -1, 1.41), new Array(-1, -1, 1.41)
  );

  let iterations = 0;
  let bestNode = openList.at(0);
  let bestDist = Infinity;

  while (openList.length > 0 && iterations < 1600) {
    iterations++;
    openList.sort((a, b) => a.f - b.f);
    const current = openList.shift();
    const curKey = key(current.col, current.row);

    const distToGoal = Math.hypot(goal.col - current.col, goal.row - current.row);
    if (distToGoal < bestDist) {
      bestDist = distToGoal;
      bestNode = current;
    }

    if (distToGoal <= 1.2) {
      return reconstructPath(cameFrom, current, targetPos);
    }

    closedSet.add(curKey);

    for (const [dc, dr, cost] of dirs) {
      const nc = current.col + dc;
      const nr = current.row + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      const nKey = key(nc, nr);
      if (closedSet.has(nKey)) continue;

      // Проверяем проходимость клетки (кроме самой клетки цели, если игрок стоит вплотную к мебели)
      if (distToGoal > 1.5 && isCellBlocked(nc, nr, wallsColliders)) {
        closedSet.add(nKey);
        continue;
      }

      const tentativeG = (gScore.get(curKey) ?? Infinity) + cost;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, current);
        gScore.set(nKey, tentativeG);
        const h = Math.hypot(goal.col - nc, goal.row - nr);
        openList.push({ col: nc, row: nr, f: tentativeG + h });
      }
    }
  }

  return reconstructPath(cameFrom, bestNode, targetPos);
}

function reconstructPath(cameFrom, endNode, finalTarget) {
  const path = new Array();
  let cur = endNode;
  const key = (c, r) => `${c},${r}`;
  while (cur && cameFrom.has(key(cur.col, cur.row))) {
    path.unshift(gridToWorld(cur.col, cur.row));
    cur = cameFrom.get(key(cur.col, cur.row));
  }
  path.push(finalTarget.clone());
  return path;
}
