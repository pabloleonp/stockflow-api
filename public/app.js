const CLP = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});

const state = {
  mode: 'demo',
  currentView: 'dashboard',
  branches: [
    { id: 'b-vld', code: 'VLD-01', name: 'Sucursal Valdivia Centro', address: 'Av. Ramón Picarte 420', city: 'Valdivia' },
    { id: 'b-tmu', code: 'TMU-01', name: 'Sucursal Temuco Alemania', address: 'Av. Alemania 850', city: 'Temuco' },
    { id: 'b-scl', code: 'SCL-01', name: 'Sucursal Santiago Providencia', address: 'Av. Providencia 1920', city: 'Santiago' },
  ],
  products: [
    { id: 'p-1', sku: 'KB-MECH-75', name: 'Teclado Mecánico 75% Hot-Swap', category: 'Periféricos', unitPrice: 64990, minStock: 5 },
    { id: 'p-2', sku: 'MON-IPS-27', name: 'Monitor IPS 27" QHD 144Hz', category: 'Monitores', unitPrice: 249990, minStock: 3 },
    { id: 'p-3', sku: 'HUB-USBC-8', name: 'Hub USB-C 8-en-1 HDMI 4K', category: 'Accesorios', unitPrice: 34990, minStock: 10 },
    { id: 'p-4', sku: 'MOU-PRO-WL', name: 'Mouse Inalámbrico Ergonómico Pro', category: 'Periféricos', unitPrice: 49990, minStock: 6 },
  ],
  inventory: [
    { branchId: 'b-vld', productId: 'p-1', quantity: 20 },
    { branchId: 'b-vld', productId: 'p-2', quantity: 8 },
    { branchId: 'b-vld', productId: 'p-3', quantity: 4 },
    { branchId: 'b-tmu', productId: 'p-1', quantity: 12 },
    { branchId: 'b-tmu', productId: 'p-4', quantity: 5 },
    { branchId: 'b-scl', productId: 'p-1', quantity: 35 },
    { branchId: 'b-scl', productId: 'p-2', quantity: 15 },
  ],
  orders: [
    {
      id: 'ord-1',
      orderNumber: 'ORD-2026-001',
      branchId: 'b-vld',
      customerName: 'Camila Rojas',
      status: 'CONFIRMED',
      items: [{ productId: 'p-1', quantity: 2, unitPrice: 64990 }],
      totalAmount: 129980,
      createdAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
    },
    {
      id: 'ord-2',
      orderNumber: 'ORD-2026-002',
      branchId: 'b-scl',
      customerName: 'TechSur SpA',
      status: 'PENDING',
      items: [{ productId: 'p-2', quantity: 1, unitPrice: 249990 }],
      totalAmount: 249990,
      createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
    },
  ],
  movements: [
    {
      id: 'm-1',
      createdAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
      type: 'IN',
      branchId: 'b-vld',
      productId: 'p-1',
      quantity: 20,
      previousQty: 0,
      newQty: 20,
      reason: 'Carga inicial de inventario',
    },
    {
      id: 'm-2',
      createdAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
      type: 'ORDER_RESERVE',
      branchId: 'b-vld',
      productId: 'p-1',
      quantity: -2,
      previousQty: 22,
      newQty: 20,
      reason: 'Reserva para pedido ORD-2026-001',
    },
  ],
};

function findBranch(id) {
  return state.branches.find((b) => b.id === id) || { code: '?', name: 'Desconocida', city: '' };
}

function findProduct(id) {
  return state.products.find((p) => p.id === id) || { sku: '?', name: 'Desconocido', category: '', unitPrice: 0, minStock: 0 };
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusBadge(status) {
  const map = {
    PENDING: ['badge-warning', 'Pendiente'],
    CONFIRMED: ['badge-info', 'Confirmado'],
    COMPLETED: ['badge-success', 'Completado'],
    CANCELLED: ['badge-danger', 'Cancelado'],
  };
  const [cls, label] = map[status] || ['badge-neutral', status];
  return `<span class="badge ${cls}">${label}</span>`;
}

function movementBadge(type) {
  const map = {
    IN: 'badge-success',
    TRANSFER_IN: 'badge-success',
    ORDER_CANCEL: 'badge-info',
    OUT: 'badge-danger',
    TRANSFER_OUT: 'badge-warning',
    ORDER_RESERVE: 'badge-warning',
    ADJUSTMENT: 'badge-neutral',
  };
  return `<span class="badge ${map[type] || 'badge-neutral'}">${type}</span>`;
}

async function checkApiHealth() {
  const pill = document.getElementById('connection-pill');
  try {
    const res = await fetch('/api/v1/health');
    const data = await res.json();
    if (res.ok && data.database === 'connected') {
      state.mode = 'live';
      pill.textContent = '● PostgreSQL Conectado';
      pill.className = 'status-pill live';
      return;
    }
  } catch {
    // Fallback to interactive demo mode
  }
  state.mode = 'demo';
  pill.textContent = '● Modo Demo Interactivo (API sin PostgreSQL)';
  pill.className = 'status-pill demo';
}

function renderKpis() {
  const totalValue = state.inventory.reduce((sum, item) => {
    const prod = findProduct(item.productId);
    return sum + item.quantity * prod.unitPrice;
  }, 0);

  const lowStockCount = state.inventory.filter((item) => {
    const prod = findProduct(item.productId);
    return item.quantity <= prod.minStock;
  }).length;

  const activeOrders = state.orders.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED').length;

  document.getElementById('kpi-grid').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">Valor Inventario</div>
      <div class="kpi-value">${CLP.format(totalValue)}</div>
      <div class="kpi-hint">${state.inventory.reduce((s, i) => s + i.quantity, 0)} unidades totales</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Sucursales Activas</div>
      <div class="kpi-value">${state.branches.length}</div>
      <div class="kpi-hint">${state.branches.map((b) => b.city).join(' · ')}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Alertas Bajo Stock</div>
      <div class="kpi-value">${lowStockCount}</div>
      <div class="kpi-hint">${lowStockCount > 0 ? 'Requiere reposición' : 'Todo saludable'}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Pedidos Activos</div>
      <div class="kpi-value">${activeOrders}</div>
      <div class="kpi-hint">${state.orders.length} pedidos totales</div>
    </div>
  `;
}

function renderDashboard() {
  renderKpis();
  document.getElementById('dash-stock-count').textContent = `${state.inventory.length} registros`;

  document.getElementById('dash-inventory-body').innerHTML = state.inventory
    .map((item) => {
      const branch = findBranch(item.branchId);
      const product = findProduct(item.productId);
      const low = item.quantity <= product.minStock;
      return `
        <tr>
          <td><strong>${branch.code}</strong> · ${branch.city}</td>
          <td>${product.name}</td>
          <td><strong>${item.quantity}</strong></td>
          <td><span class="badge ${low ? 'badge-danger' : 'badge-success'}">${low ? 'Bajo stock' : 'OK'}</span></td>
        </tr>
      `;
    })
    .join('');

  document.getElementById('dash-movements-list').innerHTML = state.movements
    .slice(0, 6)
    .map((m) => {
      const branch = findBranch(m.branchId);
      const product = findProduct(m.productId);
      const sign = m.quantity > 0 ? `+${m.quantity}` : `${m.quantity}`;
      return `
        <div class="activity-item">
          <div>
            <div>${movementBadge(m.type)} <strong>${product.sku}</strong> en ${branch.code}</div>
            <div class="activity-meta">${m.reason || ''} · ${formatDate(m.createdAt)}</div>
          </div>
          <strong>${sign}</strong>
        </div>
      `;
    })
    .join('');
}

function renderInventory() {
  const branchSelect = document.getElementById('filter-inv-branch');
  const prevBranch = branchSelect.value;
  branchSelect.innerHTML =
    '<option value="">Todas las sucursales</option>' +
    state.branches.map((b) => `<option value="${b.id}">${b.code} — ${b.name}</option>`).join('');
  branchSelect.value = prevBranch;

  const onlyLow = document.getElementById('filter-inv-low').checked;

  const filtered = state.inventory.filter((item) => {
    if (prevBranch && item.branchId !== prevBranch) return false;
    if (onlyLow && item.quantity > findProduct(item.productId).minStock) return false;
    return true;
  });

  document.getElementById('inventory-body').innerHTML = filtered
    .map((item) => {
      const branch = findBranch(item.branchId);
      const product = findProduct(item.productId);
      const low = item.quantity <= product.minStock;
      return `
        <tr>
          <td><strong>${branch.code}</strong> · ${branch.name}</td>
          <td><code>${product.sku}</code></td>
          <td>${product.name}</td>
          <td>${product.category}</td>
          <td><strong>${item.quantity}</strong></td>
          <td>${product.minStock}</td>
          <td><span class="badge ${low ? 'badge-danger' : 'badge-success'}">${low ? 'Bajo stock' : 'Normal'}</span></td>
        </tr>
      `;
    })
    .join('');
}

function renderOrders() {
  document.getElementById('orders-body').innerHTML = state.orders
    .map((order) => {
      const branch = findBranch(order.branchId);
      const itemsText = order.items
        .map((i) => `${i.quantity}x ${findProduct(i.productId).sku}`)
        .join(', ');

      let actions = '<span class="activity-meta">Sin acciones</span>';
      if (order.status === 'PENDING') {
        actions = `
          <button class="btn btn-sm btn-success" data-order-action="CONFIRMED" data-order-id="${order.id}">Confirmar</button>
          <button class="btn btn-sm btn-danger" data-order-action="CANCELLED" data-order-id="${order.id}">Cancelar</button>
        `;
      } else if (order.status === 'CONFIRMED') {
        actions = `
          <button class="btn btn-sm btn-success" data-order-action="COMPLETED" data-order-id="${order.id}">Completar</button>
          <button class="btn btn-sm btn-danger" data-order-action="CANCELLED" data-order-id="${order.id}">Cancelar</button>
        `;
      }

      return `
        <tr>
          <td><strong>${order.orderNumber}</strong></td>
          <td>${branch.code} · ${branch.city}</td>
          <td>${order.customerName}</td>
          <td>${itemsText}</td>
          <td><strong>${CLP.format(order.totalAmount)}</strong></td>
          <td>${statusBadge(order.status)}</td>
          <td>${actions}</td>
        </tr>
      `;
    })
    .join('');
}

function renderProducts() {
  const query = document.getElementById('filter-prod-search').value.trim().toLowerCase();
  const filtered = state.products.filter(
    (p) => !query || p.name.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query),
  );

  document.getElementById('products-body').innerHTML = filtered
    .map(
      (p) => `
      <tr>
        <td><code>${p.sku}</code></td>
        <td><strong>${p.name}</strong></td>
        <td>${p.category}</td>
        <td>${CLP.format(p.unitPrice)}</td>
        <td>${p.minStock} uds.</td>
      </tr>
    `,
    )
    .join('');
}

function renderBranches() {
  document.getElementById('branches-grid').innerHTML = state.branches
    .map((b) => {
      const units = state.inventory
        .filter((i) => i.branchId === b.id)
        .reduce((s, i) => s + i.quantity, 0);
      return `
        <div class="branch-card">
          <div class="branch-code">${b.code}</div>
          <strong>${b.name}</strong>
          <div class="activity-meta">${b.address}, ${b.city}</div>
          <div style="margin-top:8px"><span class="badge badge-info">${units} unidades en stock</span></div>
        </div>
      `;
    })
    .join('');
}

function renderMovements() {
  document.getElementById('movements-body').innerHTML = state.movements
    .map((m) => {
      const branch = findBranch(m.branchId);
      const product = findProduct(m.productId);
      const sign = m.quantity > 0 ? `+${m.quantity}` : `${m.quantity}`;
      return `
        <tr>
          <td>${formatDate(m.createdAt)}</td>
          <td>${movementBadge(m.type)}</td>
          <td>${branch.code}</td>
          <td>${product.sku} · ${product.name}</td>
          <td><strong>${sign}</strong></td>
          <td>${m.previousQty} → ${m.newQty}</td>
          <td>${m.reason || '-'}</td>
        </tr>
      `;
    })
    .join('');
}

function renderAll() {
  renderDashboard();
  renderInventory();
  renderOrders();
  renderProducts();
  renderBranches();
  renderMovements();

  const lowCount = state.inventory.filter((i) => i.quantity <= findProduct(i.productId).minStock).length;
  const lowPill = document.getElementById('nav-low-pill');
  if (lowPill) {
    lowPill.textContent = lowCount > 0 ? `${lowCount} bajas` : 'OK';
    lowPill.className = `nav-pill ${lowCount > 0 ? 'nav-pill-amber' : 'nav-pill-mint'}`;
  }
  const ordersPill = document.getElementById('nav-orders-pill');
  if (ordersPill) ordersPill.textContent = String(state.orders.length);
  const productsPill = document.getElementById('nav-products-pill');
  if (productsPill) productsPill.textContent = String(state.products.length);
}

const VIEW_TITLES = {
  dashboard: ['Resumen Operativo', 'Control de stock, transferencias entre sucursales y pedidos en tiempo real'],
  inventory: ['Inventario y Stock', 'Consulta por sucursal, alertas de stock mínimo y ajustes atómicos'],
  orders: ['Gestión de Pedidos', 'Descuento atómico de stock al crear y restauración automática al cancelar'],
  products: ['Catálogo de Productos', 'SKUs, categorías, precios en CLP y umbrales de alerta'],
  branches: ['Sucursales', 'Red multi-sucursal activa en Chile'],
  movements: ['Auditoría de Stock', 'Historial inmutable de entradas, salidas, transferencias y pedidos'],
};

function switchView(viewName) {
  state.currentView = viewName;
  document.querySelectorAll('.nav-item[data-view]').forEach((el) => {
    el.classList.toggle('active', el.dataset.view === viewName);
  });
  document.querySelectorAll('.step-item[data-view]').forEach((el) => {
    el.classList.toggle('active', el.dataset.view === viewName);
  });
  document.querySelectorAll('.view').forEach((el) => {
    el.classList.toggle('active', el.id === `view-${viewName}`);
  });
  const [title, subtitle] = VIEW_TITLES[viewName] || ['StockFlow', ''];
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-subtitle').textContent = subtitle;
}

// Modal helpers
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalForm = document.getElementById('modal-form');

function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalForm.innerHTML = '';
  modalForm.onsubmit = null;
}

function openModal(title, fieldsHtml, onSubmit) {
  modalTitle.textContent = title;
  modalForm.innerHTML = `
    ${fieldsHtml}
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="modal-cancel">Cancelar</button>
      <button type="submit" class="btn btn-sky">Guardar</button>
    </div>
  `;
  modalBackdrop.classList.remove('hidden');
  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  modalForm.onsubmit = (e) => {
    e.preventDefault();
    onSubmit(new FormData(modalForm));
  };
}

function branchOptions() {
  return state.branches.map((b) => `<option value="${b.id}">${b.code} — ${b.name}</option>`).join('');
}

function productOptions() {
  return state.products.map((p) => `<option value="${p.id}">${p.sku} — ${p.name} (${CLP.format(p.unitPrice)})</option>`).join('');
}

function openTransferModal() {
  openModal(
    'Transferir Stock entre Sucursales',
    `
      <div class="field"><label>Sucursal Origen</label><select name="fromBranchId" class="input" required>${branchOptions()}</select></div>
      <div class="field"><label>Sucursal Destino</label><select name="toBranchId" class="input" required>${branchOptions()}</select></div>
      <div class="field"><label>Producto</label><select name="productId" class="input" required>${productOptions()}</select></div>
      <div class="field"><label>Cantidad</label><input type="number" name="quantity" class="input" min="1" value="3" required /></div>
      <div class="field"><label>Motivo</label><input type="text" name="reason" class="input" placeholder="Rebalanceo de inventario" /></div>
    `,
    (fd) => {
      const fromBranchId = fd.get('fromBranchId');
      const toBranchId = fd.get('toBranchId');
      const productId = fd.get('productId');
      const quantity = Number(fd.get('quantity'));
      const reason = String(fd.get('reason') || '').trim();

      if (fromBranchId === toBranchId) {
        showToast('Origen y destino deben ser sucursales distintas', 'error');
        return;
      }

      const source = state.inventory.find((i) => i.branchId === fromBranchId && i.productId === productId);
      if (!source || source.quantity < quantity) {
        showToast('Stock insuficiente en la sucursal de origen', 'error');
        return;
      }

      const srcPrev = source.quantity;
      source.quantity -= quantity;

      let dest = state.inventory.find((i) => i.branchId === toBranchId && i.productId === productId);
      const destPrev = dest ? dest.quantity : 0;
      if (!dest) {
        dest = { branchId: toBranchId, productId, quantity: 0 };
        state.inventory.push(dest);
      }
      dest.quantity += quantity;

      const now = new Date().toISOString();
      state.movements.unshift(
        {
          id: `m-${Date.now()}-in`,
          createdAt: now,
          type: 'TRANSFER_IN',
          branchId: toBranchId,
          productId,
          quantity,
          previousQty: destPrev,
          newQty: dest.quantity,
          reason: reason || `Transferencia desde ${findBranch(fromBranchId).code}`,
        },
        {
          id: `m-${Date.now()}-out`,
          createdAt: now,
          type: 'TRANSFER_OUT',
          branchId: fromBranchId,
          productId,
          quantity: -quantity,
          previousQty: srcPrev,
          newQty: source.quantity,
          reason: reason || `Transferencia hacia ${findBranch(toBranchId).code}`,
        },
      );

      closeModal();
      renderAll();
      showToast(`Transferidas ${quantity} unidades (${findBranch(fromBranchId).code} → ${findBranch(toBranchId).code})`);
    },
  );
}

function openAdjustModal() {
  openModal(
    'Ajustar Stock',
    `
      <div class="field"><label>Sucursal</label><select name="branchId" class="input" required>${branchOptions()}</select></div>
      <div class="field"><label>Producto</label><select name="productId" class="input" required>${productOptions()}</select></div>
      <div class="field"><label>Tipo de Movimiento</label>
        <select name="type" class="input" required>
          <option value="IN">Entrada (IN)</option>
          <option value="OUT">Salida (OUT)</option>
          <option value="ADJUSTMENT">Fijar cantidad exacta (ADJUSTMENT)</option>
        </select>
      </div>
      <div class="field"><label>Cantidad</label><input type="number" name="quantity" class="input" min="1" value="5" required /></div>
      <div class="field"><label>Motivo</label><input type="text" name="reason" class="input" placeholder="Reposición proveedor" /></div>
    `,
    (fd) => {
      const branchId = fd.get('branchId');
      const productId = fd.get('productId');
      const type = fd.get('type');
      const quantity = Number(fd.get('quantity'));
      const reason = String(fd.get('reason') || '').trim();

      let item = state.inventory.find((i) => i.branchId === branchId && i.productId === productId);
      const prev = item ? item.quantity : 0;
      let next = prev;
      let delta = 0;

      if (type === 'IN') {
        next = prev + quantity;
        delta = quantity;
      } else if (type === 'OUT') {
        if (prev < quantity) {
          showToast('Stock insuficiente para realizar la salida', 'error');
          return;
        }
        next = prev - quantity;
        delta = -quantity;
      } else {
        next = quantity;
        delta = next - prev;
      }

      if (!item) {
        item = { branchId, productId, quantity: next };
        state.inventory.push(item);
      } else {
        item.quantity = next;
      }

      state.movements.unshift({
        id: `m-${Date.now()}`,
        createdAt: new Date().toISOString(),
        type,
        branchId,
        productId,
        quantity: delta,
        previousQty: prev,
        newQty: next,
        reason: reason || 'Ajuste manual',
      });

      closeModal();
      renderAll();
      showToast('Stock actualizado y registrado en bitácora');
    },
  );
}

function openOrderModal() {
  openModal(
    'Crear Nuevo Pedido',
    `
      <div class="field"><label>Sucursal</label><select name="branchId" class="input" required>${branchOptions()}</select></div>
      <div class="field"><label>Cliente</label><input type="text" name="customerName" class="input" placeholder="Ej. Sofía Morales" required /></div>
      <div class="field"><label>Producto</label><select name="productId" class="input" required>${productOptions()}</select></div>
      <div class="field"><label>Cantidad</label><input type="number" name="quantity" class="input" min="1" value="1" required /></div>
    `,
    (fd) => {
      const branchId = fd.get('branchId');
      const customerName = String(fd.get('customerName')).trim();
      const productId = fd.get('productId');
      const quantity = Number(fd.get('quantity'));

      const inv = state.inventory.find((i) => i.branchId === branchId && i.productId === productId);
      if (!inv || inv.quantity < quantity) {
        showToast('Stock insuficiente en esa sucursal (sobreventa bloqueada)', 'error');
        return;
      }

      const product = findProduct(productId);
      const prev = inv.quantity;
      inv.quantity -= quantity;

      const orderNumber = `ORD-2026-00${state.orders.length + 1}`;
      state.orders.unshift({
        id: `ord-${Date.now()}`,
        orderNumber,
        branchId,
        customerName,
        status: 'PENDING',
        items: [{ productId, quantity, unitPrice: product.unitPrice }],
        totalAmount: product.unitPrice * quantity,
        createdAt: new Date().toISOString(),
      });

      state.movements.unshift({
        id: `m-${Date.now()}`,
        createdAt: new Date().toISOString(),
        type: 'ORDER_RESERVE',
        branchId,
        productId,
        quantity: -quantity,
        previousQty: prev,
        newQty: inv.quantity,
        reason: `Reserva para pedido ${orderNumber}`,
      });

      closeModal();
      renderAll();
      showToast(`Pedido ${orderNumber} creado y stock descontado`);
    },
  );
}

function openProductModal() {
  openModal(
    'Nuevo Producto',
    `
      <div class="field"><label>SKU</label><input type="text" name="sku" class="input" placeholder="SSD-NVME-1TB" required /></div>
      <div class="field"><label>Nombre</label><input type="text" name="name" class="input" placeholder="SSD NVMe 1TB Gen4" required /></div>
      <div class="field"><label>Categoría</label><input type="text" name="category" class="input" placeholder="Almacenamiento" required /></div>
      <div class="field"><label>Precio (CLP)</label><input type="number" name="unitPrice" class="input" min="0" value="79990" required /></div>
      <div class="field"><label>Stock mínimo</label><input type="number" name="minStock" class="input" min="0" value="5" required /></div>
    `,
    (fd) => {
      state.products.push({
        id: `p-${Date.now()}`,
        sku: String(fd.get('sku')).trim().toUpperCase(),
        name: String(fd.get('name')).trim(),
        category: String(fd.get('category')).trim(),
        unitPrice: Number(fd.get('unitPrice')),
        minStock: Number(fd.get('minStock')),
      });
      closeModal();
      renderAll();
      showToast('Producto agregado al catálogo');
    },
  );
}

function openBranchModal() {
  openModal(
    'Nueva Sucursal',
    `
      <div class="field"><label>Código</label><input type="text" name="code" class="input" placeholder="OSR-01" required /></div>
      <div class="field"><label>Nombre</label><input type="text" name="name" class="input" placeholder="Sucursal Osorno Centro" required /></div>
      <div class="field"><label>Dirección</label><input type="text" name="address" class="input" placeholder="Av. Mackenna 500" required /></div>
      <div class="field"><label>Ciudad</label><input type="text" name="city" class="input" placeholder="Osorno" required /></div>
    `,
    (fd) => {
      state.branches.push({
        id: `b-${Date.now()}`,
        code: String(fd.get('code')).trim().toUpperCase(),
        name: String(fd.get('name')).trim(),
        address: String(fd.get('address')).trim(),
        city: String(fd.get('city')).trim(),
      });
      closeModal();
      renderAll();
      showToast('Sucursal creada correctamente');
    },
  );
}

function handleOrderStatusChange(orderId, nextStatus) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return;

  order.status = nextStatus;

  if (nextStatus === 'CANCELLED') {
    for (const item of order.items) {
      let inv = state.inventory.find((i) => i.branchId === order.branchId && i.productId === item.productId);
      const prev = inv ? inv.quantity : 0;
      if (!inv) {
        inv = { branchId: order.branchId, productId: item.productId, quantity: 0 };
        state.inventory.push(inv);
      }
      inv.quantity += item.quantity;

      state.movements.unshift({
        id: `m-${Date.now()}-${item.productId}`,
        createdAt: new Date().toISOString(),
        type: 'ORDER_CANCEL',
        branchId: order.branchId,
        productId: item.productId,
        quantity: item.quantity,
        previousQty: prev,
        newQty: inv.quantity,
        reason: `Stock restaurado al cancelar ${order.orderNumber}`,
      });
    }
    showToast(`Pedido ${order.orderNumber} cancelado y stock restaurado`);
  } else {
    showToast(`Pedido ${order.orderNumber} marcado como ${nextStatus}`);
  }

  renderAll();
}

// Event bindings
document.getElementById('sidebar-nav').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-view]');
  if (btn) switchView(btn.dataset.view);
});

const topStepper = document.getElementById('top-stepper');
if (topStepper) {
  topStepper.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) switchView(btn.dataset.view);
  });
}

document.addEventListener('click', (e) => {
  const jump = e.target.closest('[data-jump]');
  if (jump) switchView(jump.dataset.jump);

  const orderBtn = e.target.closest('[data-order-action]');
  if (orderBtn) {
    handleOrderStatusChange(orderBtn.dataset.orderId, orderBtn.dataset.orderAction);
  }
});

document.getElementById('modal-close').addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

document.getElementById('btn-open-transfer').addEventListener('click', openTransferModal);
document.getElementById('btn-open-order').addEventListener('click', openOrderModal);
document.getElementById('btn-open-order-2').addEventListener('click', openOrderModal);
document.getElementById('btn-open-adjust').addEventListener('click', openAdjustModal);
document.getElementById('btn-open-product').addEventListener('click', openProductModal);
document.getElementById('btn-open-branch').addEventListener('click', openBranchModal);

document.getElementById('filter-inv-branch').addEventListener('change', renderInventory);
document.getElementById('filter-inv-low').addEventListener('change', renderInventory);
document.getElementById('filter-prod-search').addEventListener('input', renderProducts);

// Boot
checkApiHealth();
renderAll();
