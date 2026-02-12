import { SetMetadata } from '@nestjs/common';

export type AuditMeta = {
  action: string; // e.g. PRODUCT_CREATE
  entityType: string; // e.g. Product
};

export const AUDIT_KEY = 'audit_meta';
export const Audit = (meta: AuditMeta) => SetMetadata(AUDIT_KEY, meta);
