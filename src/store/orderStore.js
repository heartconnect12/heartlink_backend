'use strict';

const TERMINAL_STATUSES = new Set([30, 40]);

/**
 * In-memory idempotent order store.
 * Replace with PostgreSQL / Firestore transactions in multi-instance production.
 */
class OrderStore {
  constructor() {
    this.orders = new Map();
  }

  create(order) {
    if (this.orders.has(order.orderNum)) {
      throw new Error(`Duplicate orderNum: ${order.orderNum}`);
    }
    const now = new Date().toISOString();
    const record = {
      ...order,
      status: 10,
      createdAt: now,
      updatedAt: now,
    };
    this.orders.set(order.orderNum, record);
    return record;
  }

  get(orderNum) {
    return this.orders.get(orderNum) || null;
  }

  /**
   * Idempotently applies a status update from a webhook or query.
   * Terminal states (30=success, 40=failure) are never overwritten.
   */
  applyStatusUpdate(orderNum, update) {
    const existing = this.orders.get(orderNum);
    const nextStatus = Number(update.status);

    if (!existing) {
      const now = new Date().toISOString();
      const record = {
        orderNum,
        ...update,
        status: nextStatus,
        createdAt: now,
        updatedAt: now,
      };
      this.orders.set(orderNum, record);
      return { record, applied: true, wasTerminal: false };
    }

    if (TERMINAL_STATUSES.has(existing.status)) {
      return { record: existing, applied: false, wasTerminal: true };
    }

    const updated = {
      ...existing,
      ...update,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    this.orders.set(orderNum, updated);
    return { record: updated, applied: true, wasTerminal: false };
  }
}

module.exports = { OrderStore, TERMINAL_STATUSES };
