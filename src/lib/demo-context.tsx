'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { LocalDemoRepository, STORAGE_KEY } from '@/data/local-repository';
import type { OrderRepository } from '@/data/repository';
import type { Receipt } from '@/domain/summary';
import type { Catalog, ItemSelection, Role, Shop } from '@/domain/types';
import { addLine, type CartLine, type Carts } from './cart';

const KEYS = {
  shop: 'pedidos-demo:shop',
  role: 'pedidos-demo:role',
  carts: 'pedidos-demo:carts',
  receipts: 'pedidos-demo:receipts',
};

export interface Demo {
  repo: OrderRepository;
  catalog: Catalog;
  shop: Shop;
  role: Role;
  /** muda sempre que os dados mudam, para as telas recarregarem */
  revision: number;
  now: Date;
  ignoreHours: boolean;
  cart: CartLine[];
  setShop(shopId: string): void;
  setRole(role: Role): void;
  addToCart(selection: ItemSelection): void;
  setLineQty(lineId: string, qty: number): void;
  removeLine(lineId: string): void;
  clearCart(): void;
  saveReceipt(receipt: Receipt): void;
  findReceipt(orderId: string): Receipt | null;
  refresh(): Promise<void>;
  restore(): Promise<void>;
  announce(message: string): void;
}

const DemoContext = createContext<Demo | null>(null);

/** null enquanto o navegador ainda não carregou os dados. */
export const useDemo = () => useContext(DemoContext);

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface Loaded {
  catalog: Catalog;
  shopId: string;
  role: Role;
  carts: Carts;
  ignoreHours: boolean;
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const [repo, setRepo] = useState<OrderRepository | null>(null);
  const [state, setState] = useState<Loaded | null>(null);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [toast, setToast] = useState('');
  const toastTimers = useRef<number[]>([]);
  // a loja desta aba: outra aba pode ter escolhido outra
  const shopRef = useRef('');

  const announce = useCallback((message: string) => {
    toastTimers.current.forEach(clearTimeout);
    // limpar antes garante que a mesma frase seja anunciada de novo
    setToast('');
    toastTimers.current = [
      window.setTimeout(() => setToast(message), 60),
      window.setTimeout(() => setToast(''), 3500),
    ];
  }, []);

  useEffect(() => {
    let active = true;
    const repository = new LocalDemoRepository(localStorage);

    async function load() {
      const catalog = await repository.loadCatalog();
      const url = new URL(window.location.href);
      const slug = url.searchParams.get('loja');
      const saved = localStorage.getItem(KEYS.shop);
      const shop =
        catalog.shops.find((s) => s.slug === slug) ??
        catalog.shops.find((s) => s.id === saved) ??
        catalog.shops[0]!;
      const ignoreHours = await repository.isIgnoringHours(shop.id);
      if (!active) return;
      localStorage.setItem(KEYS.shop, shop.id);
      // ?loja= vale uma vez: se ficasse na URL, desfaria a troca de loja a cada recarga
      if (slug !== null) {
        url.searchParams.delete('loja');
        window.history.replaceState(window.history.state, '', url);
      }
      shopRef.current = shop.id;
      setRepo(repository);
      setState({
        catalog,
        shopId: shop.id,
        role: localStorage.getItem(KEYS.role) === 'staff' ? 'staff' : 'owner',
        carts: readJson<Carts>(KEYS.carts, {}),
        ignoreHours,
      });
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!repo) return;
    const catalog = await repo.loadCatalog();
    const ignoreHours = await repo.isIgnoringHours(shopRef.current);
    setState((current) => current && { ...current, catalog, ignoreHours });
    setNow(new Date());
    setRevision((r) => r + 1);
  }, [repo]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    // mantém o painel aberto em outra aba em dia
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) void refresh();
      if (event.key === KEYS.carts) {
        setState((current) => current && { ...current, carts: readJson<Carts>(KEYS.carts, {}) });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh]);

  const shop = state?.catalog.shops.find((s) => s.id === state.shopId) ?? null;

  useEffect(() => {
    if (shop) document.documentElement.dataset.shop = shop.slug;
  }, [shop]);

  const updateCart = useCallback((change: (lines: CartLine[]) => CartLine[]) => {
    setState((current) => {
      if (!current) return current;
      const carts = { ...current.carts, [current.shopId]: change(current.carts[current.shopId] ?? []) };
      localStorage.setItem(KEYS.carts, JSON.stringify(carts));
      return { ...current, carts };
    });
  }, []);

  const demo = useMemo<Demo | null>(() => {
    if (!repo || !state || !shop) return null;
    return {
      repo,
      catalog: state.catalog,
      shop,
      role: state.role,
      revision,
      now,
      ignoreHours: state.ignoreHours,
      cart: state.carts[shop.id] ?? [],
      announce,
      refresh,
      setShop(shopId) {
        localStorage.setItem(KEYS.shop, shopId);
        shopRef.current = shopId;
        setState((current) => current && { ...current, shopId });
        void repo.isIgnoringHours(shopId).then((ignoreHours) => {
          setState((current) => current && { ...current, ignoreHours });
        });
      },
      setRole(role) {
        localStorage.setItem(KEYS.role, role);
        setState((current) => current && { ...current, role });
      },
      addToCart: (selection) => updateCart((lines) => addLine(lines, selection, crypto.randomUUID())),
      setLineQty: (lineId, qty) =>
        updateCart((lines) =>
          lines.map((l) => (l.id === lineId ? { ...l, qty: Math.max(1, Math.min(50, qty)) } : l)),
        ),
      removeLine: (lineId) => updateCart((lines) => lines.filter((l) => l.id !== lineId)),
      clearCart: () => updateCart(() => []),
      saveReceipt(receipt) {
        const list = [receipt, ...readJson<Receipt[]>(KEYS.receipts, [])].slice(0, 10);
        localStorage.setItem(KEYS.receipts, JSON.stringify(list));
      },
      findReceipt: (orderId) =>
        readJson<Receipt[]>(KEYS.receipts, []).find((r) => r.orderId === orderId) ?? null,
      async restore() {
        localStorage.removeItem(KEYS.carts);
        localStorage.removeItem(KEYS.receipts);
        await repo.restore();
        setState((current) => current && { ...current, carts: {} });
        await refresh();
        announce('Dados de exemplo restaurados.');
      },
    };
  }, [repo, state, shop, revision, now, announce, refresh, updateCart]);

  return (
    <DemoContext.Provider value={demo}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && <p className="toast">{toast}</p>}
      </div>
    </DemoContext.Provider>
  );
}
