export interface ProductItem {
  id: string;
  imageUrl: string;
  alt: string;
  sortOrder: number;
  createdAt: string;
}

export interface ContactInfo {
  phone: string;
  whatsapp: string;
}

export interface AdminStatus {
  configured: boolean;
  source: 'env' | 'stored' | 'none';
}
