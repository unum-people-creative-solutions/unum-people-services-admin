import { render, screen, fireEvent, within } from '@testing-library/react';
import { Sidebar } from './Sidebar';
import { expect, test, vi, describe, beforeEach } from 'vitest';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '../store/useAuthStore';

// Mock next/navigation
vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => '/dashboard'),
  useRouter: vi.fn(() => ({
    push: vi.fn(),
  })),
}));

// Mock useAuthStore
vi.mock('../store/useAuthStore', () => ({
  useAuthStore: vi.fn(),
}));

describe('Sidebar Component', () => {
  const mockPush = vi.fn();
  const mockLogout = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRouter).mockReturnValue({ push: mockPush } as unknown as ReturnType<typeof useRouter>);
    vi.mocked(useAuthStore).mockReturnValue({ logout: mockLogout } as unknown as ReturnType<typeof useAuthStore>);
  });

  test('renders all menu links', () => {
    render(<Sidebar />);
    
    expect(screen.getByText('Visão Geral')).toBeDefined();
    expect(screen.getByText('Gestão de Tenants')).toBeDefined();
    expect(screen.getByText('Planos')).toBeDefined();
    expect(screen.getByText('Termos')).toBeDefined();
    expect(screen.getByText('Monitoramento')).toBeDefined();
  });

  test('calls logout and redirects when "Sair do Sistema" is clicked', () => {
    render(<Sidebar />);
    
    const logoutButton = screen.getByRole('button', { name: /Sair do Sistema/i });
    fireEvent.click(logoutButton);
    
    expect(mockLogout).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  test('highlights active link based on pathname', () => {
    vi.mocked(usePathname).mockReturnValue('/tenants');
    
    render(<Sidebar />);
    
    const tenantsLink = screen.getByRole('link', { name: /Gestão de Tenants/i });
    expect(tenantsLink.className).toContain('bg-primary-50');
    expect(tenantsLink.className).toContain('text-primary-700');
  });

  test('opens and closes mobile menu', () => {
    render(<Sidebar />);
    
    const menuButton = screen.getByLabelText(/Abrir menu/i);
    fireEvent.click(menuButton);
    
    // After opening, the button label should change (if implemented that way)
    expect(screen.getByLabelText(/Fechar menu/i)).toBeDefined();
    
    // Aside should have translate-x-0 class
    const aside = screen.getByRole('complementary');
    expect(aside.className).toContain('translate-x-0');
  });

  test('keyboard navigation: links are focusable', () => {
    render(<Sidebar />);
    
    const links = screen.getAllByRole('link');
    links.forEach(link => {
      link.focus();
      expect(document.activeElement).toBe(link);
    });
  });
});

// gestao-de-acesso-f2 RF-16: item Papéis no menu.
test('menu tem Papéis entre Planos e Termos', () => {
  vi.mocked(useAuthStore).mockReturnValue({ logout: vi.fn() } as unknown as ReturnType<typeof useAuthStore>);
  vi.mocked(useRouter).mockReturnValue({ push: vi.fn() } as unknown as ReturnType<typeof useRouter>);
  render(<Sidebar />);
  const links = screen.getAllByRole('link').map((l) => l.getAttribute('href'));
  expect(links).toContain('/acessos/papeis');
  expect(links.indexOf('/acessos/papeis')).toBe(links.indexOf('/plans') + 1);
  expect(screen.getByRole('link', { name: /Papéis/ })).toHaveAttribute('href', '/acessos/papeis');
});

// modo-teste-fase3 AC 14: item Flags no menu, logo depois de Termos.
test('menu tem Flags logo depois de Termos', () => {
  vi.mocked(useAuthStore).mockReturnValue({ logout: vi.fn() } as unknown as ReturnType<typeof useAuthStore>);
  vi.mocked(useRouter).mockReturnValue({ push: vi.fn() } as unknown as ReturnType<typeof useRouter>);
  render(<Sidebar />);
  const links = screen.getAllByRole('link').map((l) => l.getAttribute('href'));
  expect(links.indexOf('/flags')).toBe(links.indexOf('/terms') + 1);
  expect(screen.getByRole('link', { name: /Flags/ })).toHaveAttribute('href', '/flags');
});

// jornada-do-visitante spec-2-painel RF-2-09: item Jornada logo depois do Dashboard.
test('menu tem Jornada logo depois do Dashboard, ativo nas páginas da jornada', () => {
  vi.mocked(useAuthStore).mockReturnValue({ logout: vi.fn() } as unknown as ReturnType<typeof useAuthStore>);
  vi.mocked(useRouter).mockReturnValue({ push: vi.fn() } as unknown as ReturnType<typeof useRouter>);
  vi.mocked(usePathname).mockReturnValue('/dashboard/jornada/5b1f8a3c-2d4e-4f6a-8b9c-0d1e2f2da0b6');
  render(<Sidebar />);
  const nav = screen.getByRole('navigation');
  const links = within(nav).getAllByRole('link').map((l) => l.getAttribute('href'));
  expect(links.indexOf('/dashboard/jornada')).toBe(links.indexOf('/dashboard') + 1);
  const jornada = within(nav).getByRole('link', { name: 'Jornada' });
  expect(jornada).toHaveAttribute('aria-current', 'page');
  expect(within(nav).getByRole('link', { name: 'Visão Geral' })).not.toHaveAttribute('aria-current');
});

// esteira-ao-vivo S1-1: item Esteira logo depois de Jornada, no menu do PC e no do celular.
function montarMenu(pathname: string) {
  vi.mocked(useAuthStore).mockReturnValue({ logout: vi.fn() } as unknown as ReturnType<typeof useAuthStore>);
  vi.mocked(useRouter).mockReturnValue({ push: vi.fn() } as unknown as ReturnType<typeof useRouter>);
  vi.mocked(usePathname).mockReturnValue(pathname);
  render(<Sidebar />);
  return within(screen.getByRole('navigation'));
}

test('menu tem Esteira logo depois de Jornada', () => {
  const nav = montarMenu('/dashboard');
  const links = nav.getAllByRole('link').map((l) => l.getAttribute('href'));
  expect(links.indexOf('/dashboard/esteira')).toBe(links.indexOf('/dashboard/jornada') + 1);
  expect(nav.getByRole('link', { name: 'Esteira' })).toHaveAttribute('href', '/dashboard/esteira');
});

test('tocar em Esteira fecha o menu do celular', () => {
  const nav = montarMenu('/dashboard');
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
  expect(screen.getByRole('complementary').className).toContain('translate-x-0');
  expect(screen.getByRole('complementary').className).not.toContain('-translate-x-full');

  fireEvent.click(nav.getByRole('link', { name: 'Esteira' }));

  expect(screen.getByRole('complementary').className).toContain('-translate-x-full');
  expect(screen.getByRole('button', { name: 'Abrir menu' })).toBeInTheDocument();
});

test('a barra lateral do PC fica à vista com Esteira', () => {
  const nav = montarMenu('/dashboard');
  // No PC (lg) a barra não sai da tela: lg:translate-x-0 vale com o menu fechado, sem o botão de menu.
  expect(screen.getByRole('complementary').className).toContain('lg:translate-x-0');
  expect(screen.getByRole('button', { name: 'Abrir menu' })).toHaveClass('lg:hidden');
  expect(screen.getByRole('complementary')).toContainElement(nav.getByRole('link', { name: 'Esteira' }));
});

test('em /dashboard/esteira só Esteira fica ativo', () => {
  const nav = montarMenu('/dashboard/esteira');
  const ativos = nav.getAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page');
  expect(ativos.map((l) => l.getAttribute('href'))).toEqual(['/dashboard/esteira']);
  expect(nav.getByRole('link', { name: 'Visão Geral' })).not.toHaveAttribute('aria-current');
  expect(nav.getByRole('link', { name: 'Jornada' })).not.toHaveAttribute('aria-current');
});
