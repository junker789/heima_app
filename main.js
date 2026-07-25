const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const Database = require('better-sqlite3');

// ==================== 数据库初始化 ====================

let db;

function initDatabase() {
  // 数据库文件存在用户数据目录（Windows: %APPDATA%, Mac: ~/Library/Application Support）
  const dbPath = path.join(app.getPath('userData'), 'ledger.db');
  db = new Database(dbPath);

  // 开启 WAL 模式，提升性能
  db.pragma('journal_mode = WAL');

  // 创建支出记录表
  db.exec(`
    CREATE TABLE IF NOT EXISTS expenses (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      amount      REAL    NOT NULL,
      category_main TEXT  NOT NULL,
      category_sub  TEXT  NOT NULL,
      date        TEXT    NOT NULL,
      note        TEXT    DEFAULT '',
      created_at  TEXT    NOT NULL
    )
  `);
}

// ==================== IPC 处理器 ====================

function setupIPC() {
  // --- 添加支出记录 ---
  ipcMain.handle('expense:add', (_event, data) => {
    const stmt = db.prepare(`
      INSERT INTO expenses (amount, category_main, category_sub, date, note, created_at)
      VALUES (@amount, @category_main, @category_sub, @date, @note, @created_at)
    `);
    const result = stmt.run({
      amount: data.amount,
      category_main: data.category_main,
      category_sub: data.category_sub,
      date: data.date,
      note: data.note || '',
      created_at: data.created_at || new Date().toISOString()
    });
    return { success: true, id: result.lastInsertRowid };
  });

  // --- 获取所有记录 ---
  ipcMain.handle('expense:getAll', () => {
    const rows = db.prepare(
      'SELECT * FROM expenses ORDER BY date DESC, id DESC'
    ).all();
    return rows;
  });

  // --- 删除记录 ---
  ipcMain.handle('expense:delete', (_event, id) => {
    db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    return { success: true };
  });

  // --- 获取统计数据 ---
  ipcMain.handle('expense:getStats', (_event, { monthPrefix, today }) => {
    // 本月总额
    const monthRow = db.prepare(
      'SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE date LIKE ?'
    ).get(monthPrefix + '%');

    // 今日总额
    const todayRow = db.prepare(
      'SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE date = ?'
    ).get(today);

    // 总记录数
    const countRow = db.prepare(
      'SELECT COUNT(*) as count FROM expenses'
    ).get();

    return {
      monthTotal: monthRow.total,
      todayTotal: todayRow.total,
      totalCount: countRow.count
    };
  });

  // --- 获取分类统计（本月） ---
  ipcMain.handle('expense:getCategoryStats', (_event, monthPrefix) => {
    const rows = db.prepare(`
      SELECT category_main, SUM(amount) as total
      FROM expenses
      WHERE date LIKE ?
      GROUP BY category_main
      ORDER BY total DESC
    `).all(monthPrefix + '%');
    return rows;
  });

  // --- 导出所有数据 ---
  ipcMain.handle('expense:exportAll', () => {
    const rows = db.prepare('SELECT * FROM expenses ORDER BY date DESC, id DESC').all();
    return rows;
  });

  // --- 导入数据 ---
  ipcMain.handle('expense:importData', (_event, records) => {
    const insertStmt = db.prepare(`
      INSERT OR REPLACE INTO expenses (id, amount, category_main, category_sub, date, note, created_at)
      VALUES (@id, @amount, @category_main, @category_sub, @date, @note, @created_at)
    `);

    const upsertAll = db.transaction((items) => {
      for (const item of items) {
        insertStmt.run(item);
      }
    });

    upsertAll(records);
    return { success: true, count: records.length };
  });

  // --- 清空所有数据 ---
  ipcMain.handle('expense:clearAll', () => {
    db.prepare('DELETE FROM expenses').run();
    return { success: true };
  });
}

// ==================== 窗口创建 ====================

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 900,
    height: 680,
    minWidth: 700,
    minHeight: 500,
    title: '黑马记账本',
    icon: undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  // 开发时打开 DevTools（交付前注释掉）
  // mainWindow.webContents.openDevTools();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ==================== 应用生命周期 ====================

app.whenReady().then(() => {
  initDatabase();
  setupIPC();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (db) db.close();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
