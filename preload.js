const { contextBridge, ipcRenderer } = require('electron');

// 通过 contextBridge 安全地向渲染进程暴露 API
// 渲染进程通过 window.ledgerAPI 调用这些方法
contextBridge.exposeInMainWorld('ledgerAPI', {
  // 添加一笔支出
  addExpense: (data) => ipcRenderer.invoke('expense:add', data),

  // 获取所有支出记录
  getAllExpenses: () => ipcRenderer.invoke('expense:getAll'),

  // 删除一条记录
  deleteExpense: (id) => ipcRenderer.invoke('expense:delete', id),

  // 获取统计数据（本月总额、今日总额、总记录数）
  getStats: (monthPrefix, today) => ipcRenderer.invoke('expense:getStats', { monthPrefix, today }),

  // 获取本月分类统计
  getCategoryStats: (monthPrefix) => ipcRenderer.invoke('expense:getCategoryStats', monthPrefix),

  // 导出所有数据
  exportAll: () => ipcRenderer.invoke('expense:exportAll'),

  // 导入数据
  importData: (records) => ipcRenderer.invoke('expense:importData', records),

  // 清空所有数据
  clearAll: () => ipcRenderer.invoke('expense:clearAll')
});
