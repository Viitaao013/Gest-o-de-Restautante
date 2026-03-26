import React, { useState, useEffect } from 'react';
import { Routes, Route, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LayoutDashboard, UtensilsCrossed, List, QrCode, LogOut, Plus, Trash2, Edit2, Store, ChefHat, BellRing, Calculator } from 'lucide-react';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, updateDoc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { QRCodeSVG } from 'qrcode.react';

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [setupName, setSetupName] = useState('');
  const [isSettingUp, setIsSettingUp] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupName.trim() || !user) return;
    setIsSettingUp(true);
    try {
      const slug = setupName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const restRef = await addDoc(collection(db, 'restaurants'), {
        name: setupName,
        slug,
        ownerId: user.uid,
        createdAt: new Date().toISOString(),
        plan: 'free',
        active: true
      });
      
      await setDoc(doc(db, 'users', user.uid), {
        restaurantId: restRef.id,
        role: 'admin',
        email: user.email || 'anonimo@teste.com',
        name: user.name || 'Usuário Anônimo'
      }, { merge: true });
      
      window.location.reload(); // Reload to update auth context
    } catch (error) {
      console.error(error);
      setIsSettingUp(false);
    }
  };

  if (!user?.restaurantId) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-50 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md text-center">
          <div className="mb-6 flex justify-center text-orange-500">
            <Store size={48} />
          </div>
          <h2 className="text-2xl font-bold text-zinc-900 mb-2">Bem-vindo!</h2>
          <p className="text-zinc-500 mb-8">Para começar, crie o seu restaurante.</p>
          <form onSubmit={handleSetup}>
            <input 
              type="text" 
              required
              value={setupName}
              onChange={e => setSetupName(e.target.value)}
              placeholder="Nome do Restaurante" 
              className="w-full p-3 border border-zinc-200 rounded-lg mb-4 focus:ring-2 focus:ring-orange-500 outline-none"
            />
            <button 
              type="submit" 
              disabled={isSettingUp}
              className="w-full bg-orange-500 text-white font-bold py-3 rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50"
            >
              {isSettingUp ? 'Criando...' : 'Criar Restaurante'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-zinc-50">
      {/* Sidebar */}
      <div className="w-64 bg-zinc-900 text-white flex flex-col">
        <div className="p-6">
          <h2 className="text-xl font-bold text-orange-500">Admin Panel</h2>
          <p className="text-xs text-zinc-400 mt-1">{user?.email}</p>
        </div>
        
        <nav className="flex-1 px-4 space-y-2">
          <Link to="/admin" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-zinc-800 transition-colors">
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </Link>
          <Link to="/admin/categories" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-zinc-800 transition-colors">
            <List size={20} />
            <span>Categorias</span>
          </Link>
          <Link to="/admin/products" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-zinc-800 transition-colors">
            <UtensilsCrossed size={20} />
            <span>Produtos</span>
          </Link>
          <Link to="/admin/tables" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-zinc-800 transition-colors">
            <QrCode size={20} />
            <span>Mesas & QR Codes</span>
          </Link>
          <Link to="/kitchen" target="_blank" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-zinc-800 transition-colors">
            <ChefHat size={20} />
            <span>Painel Cozinha</span>
          </Link>
          <Link to="/waiter" target="_blank" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-zinc-800 transition-colors">
            <BellRing size={20} />
            <span>Painel Garçom</span>
          </Link>
          <Link to="/cashier" target="_blank" className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-zinc-800 transition-colors">
            <Calculator size={20} />
            <span>Painel Pagamento</span>
          </Link>
        </nav>

        <div className="p-4">
          <button 
            onClick={handleLogout}
            className="flex w-full items-center gap-3 px-4 py-3 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <LogOut size={20} />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <div className="p-8">
          <Routes>
            <Route path="/" element={<DashboardHome />} />
            <Route path="/categories" element={<CategoriesManager />} />
            <Route path="/products" element={<ProductsManager />} />
            <Route path="/tables" element={<TablesManager />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}

function DashboardHome() {
  const { user } = useAuth();
  const [stats, setStats] = useState({ ordersToday: 0, revenueToday: 0, activeProducts: 0 });
  const [isResetting, setIsResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const fetchStats = async () => {
    if (!user?.restaurantId) return;
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const qOrders = query(
        collection(db, 'orders'), 
        where('restaurantId', '==', user.restaurantId),
        where('createdAt', '>=', today.toISOString())
      );
      const qProducts = query(
        collection(db, 'products'), 
        where('restaurantId', '==', user.restaurantId),
        where('active', '==', true)
      );

      const [ordersSnap, productsSnap] = await Promise.all([getDocs(qOrders), getDocs(qProducts)]);
      
      const revenue = ordersSnap.docs.reduce((sum, doc) => {
        const data = doc.data();
        return data.status === 'paid' ? sum + data.total : sum;
      }, 0);

      setStats({
        ordersToday: ordersSnap.size,
        revenueToday: revenue,
        activeProducts: productsSnap.size
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [user?.restaurantId]);

  const handleResetOrders = async () => {
    if (!user?.restaurantId) return;
    setIsResetting(true);
    try {
      const qOrders = query(
        collection(db, 'orders'),
        where('restaurantId', '==', user.restaurantId)
      );
      const snapshot = await getDocs(qOrders);
      
      // Delete in batches of 500 (Firestore limit)
      const batches = [];
      let currentBatch = writeBatch(db);
      let operationCount = 0;

      snapshot.docs.forEach((document) => {
        currentBatch.delete(document.ref);
        operationCount++;

        if (operationCount === 500) {
          batches.push(currentBatch.commit());
          currentBatch = writeBatch(db);
          operationCount = 0;
        }
      });

      if (operationCount > 0) {
        batches.push(currentBatch.commit());
      }

      await Promise.all(batches);
      await fetchStats(); // Refresh stats after deletion
      setShowResetConfirm(false);
      alert("Todos os pedidos foram apagados com sucesso!");
    } catch (error) {
      console.error("Error resetting orders:", error);
      alert("Erro ao resetar pedidos.");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-zinc-900">Visão Geral</h1>
        <button
          onClick={() => setShowResetConfirm(true)}
          className="flex items-center gap-2 bg-red-50 text-red-600 hover:bg-red-100 px-4 py-2 rounded-lg font-medium transition-colors"
        >
          <Trash2 size={18} />
          Zerar Pedidos e Faturamento
        </button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-zinc-100">
          <h3 className="text-zinc-500 text-sm font-medium">Pedidos Hoje</h3>
          <p className="text-3xl font-bold text-zinc-900 mt-2">{stats.ordersToday}</p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-zinc-100">
          <h3 className="text-zinc-500 text-sm font-medium">Faturamento (Pagos Hoje)</h3>
          <p className="text-3xl font-bold text-zinc-900 mt-2">
            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(stats.revenueToday)}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-zinc-100">
          <h3 className="text-zinc-500 text-sm font-medium">Produtos Ativos</h3>
          <p className="text-3xl font-bold text-zinc-900 mt-2">{stats.activeProducts}</p>
        </div>
      </div>

      <ConfirmModal
        isOpen={showResetConfirm}
        title="Zerar Pedidos e Faturamento"
        message="Tem certeza que deseja apagar TODOS os pedidos do seu restaurante? Esta ação é irreversível e zerará o seu faturamento e histórico de pedidos."
        onConfirm={handleResetOrders}
        onCancel={() => setShowResetConfirm(false)}
      />
    </div>
  );
}

function ConfirmModal({ isOpen, title, message, onConfirm, onCancel }: { isOpen: boolean, title: string, message: string, onConfirm: () => void, onCancel: () => void }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="mb-2 text-lg font-bold text-zinc-900">{title}</h3>
        <p className="mb-6 text-sm text-zinc-500">{message}</p>
        <div className="flex justify-end gap-3">
          <button onClick={onCancel} className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">
            Cancelar
          </button>
          <button onClick={onConfirm} className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-600">
            Excluir
          </button>
        </div>
      </div>
    </div>
  );
}

function CategoriesManager() {
  const { user } = useAuth();
  const [categories, setCategories] = useState<any[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.restaurantId) return;
    const fetchCats = async () => {
      const q = query(collection(db, 'categories'), where('restaurantId', '==', user.restaurantId));
      const snapshot = await getDocs(q);
      setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    };
    fetchCats();
  }, [user?.restaurantId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim() || !user?.restaurantId) return;
    try {
      const docRef = await addDoc(collection(db, 'categories'), {
        restaurantId: user.restaurantId,
        name: newCategory,
        order: categories.length,
        active: true
      });
      setCategories([...categories, { id: docRef.id, restaurantId: user.restaurantId, name: newCategory, order: categories.length, active: true }]);
      setNewCategory('');
    } catch (error) {
      console.error(error);
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      await deleteDoc(doc(db, 'categories', itemToDelete));
      setCategories(categories.filter(c => c.id !== itemToDelete));
      setItemToDelete(null);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div>
      <ConfirmModal 
        isOpen={!!itemToDelete} 
        title="Excluir Categoria" 
        message="Tem certeza que deseja excluir esta categoria? Esta ação não pode ser desfeita."
        onConfirm={confirmDelete}
        onCancel={() => setItemToDelete(null)}
      />
      <h1 className="text-2xl font-bold text-zinc-900 mb-6">Categorias</h1>
      <form onSubmit={handleAdd} className="flex gap-4 mb-8">
        <input 
          type="text" 
          value={newCategory} 
          onChange={e => setNewCategory(e.target.value)} 
          placeholder="Nova categoria" 
          className="flex-1 p-3 rounded-lg border border-zinc-200 focus:ring-2 focus:ring-orange-500 outline-none"
        />
        <button type="submit" className="bg-zinc-900 text-white px-6 py-3 rounded-lg font-medium flex items-center gap-2 hover:bg-zinc-800">
          <Plus size={20} /> Adicionar
        </button>
      </form>

      <div className="bg-white rounded-xl shadow-sm border border-zinc-100 overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-zinc-50 border-b border-zinc-100">
            <tr>
              <th className="p-4 font-medium text-zinc-500">Nome</th>
              <th className="p-4 font-medium text-zinc-500 w-24">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {categories.map(cat => (
              <tr key={cat.id} className="hover:bg-zinc-50">
                <td className="p-4 font-medium text-zinc-900">{cat.name}</td>
                <td className="p-4">
                  <button onClick={() => setItemToDelete(cat.id)} className="text-red-500 hover:text-red-700 p-2">
                    <Trash2 size={18} />
                  </button>
                </td>
              </tr>
            ))}
            {categories.length === 0 && (
              <tr><td colSpan={2} className="p-8 text-center text-zinc-500">Nenhuma categoria cadastrada.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProductsManager() {
  const { user } = useAuth();
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ name: '', description: '', price: '', categoryId: '', imageUrl: '' });
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.restaurantId) return;
    const fetchData = async () => {
      const pQ = query(collection(db, 'products'), where('restaurantId', '==', user.restaurantId));
      const cQ = query(collection(db, 'categories'), where('restaurantId', '==', user.restaurantId));
      const [pSnap, cSnap] = await Promise.all([getDocs(pQ), getDocs(cQ)]);
      setProducts(pSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setCategories(cSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    };
    fetchData();
  }, [user?.restaurantId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.restaurantId) return;
    try {
      const newProd = {
        restaurantId: user.restaurantId,
        name: formData.name,
        description: formData.description,
        price: parseFloat(formData.price),
        categoryId: formData.categoryId,
        imageUrl: formData.imageUrl,
        active: true,
        available: true
      };
      const docRef = await addDoc(collection(db, 'products'), newProd);
      setProducts([...products, { id: docRef.id, ...newProd }]);
      setShowForm(false);
      setFormData({ name: '', description: '', price: '', categoryId: '', imageUrl: '' });
    } catch (error) {
      console.error(error);
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      await deleteDoc(doc(db, 'products', itemToDelete));
      setProducts(products.filter(p => p.id !== itemToDelete));
      setItemToDelete(null);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div>
      <ConfirmModal 
        isOpen={!!itemToDelete} 
        title="Excluir Produto" 
        message="Tem certeza que deseja excluir este produto? Esta ação não pode ser desfeita."
        onConfirm={confirmDelete}
        onCancel={() => setItemToDelete(null)}
      />
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-zinc-900">Produtos</h1>
        <button onClick={() => setShowForm(!showForm)} className="bg-zinc-900 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2 hover:bg-zinc-800">
          <Plus size={20} /> Novo Produto
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleAdd} className="bg-white p-6 rounded-xl shadow-sm border border-zinc-100 mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="col-span-full md:col-span-1">
            <label className="block text-sm font-medium text-zinc-700 mb-1">Nome</label>
            <input required type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg" />
          </div>
          <div className="col-span-full md:col-span-1">
            <label className="block text-sm font-medium text-zinc-700 mb-1">Preço (R$)</label>
            <input required type="number" step="0.01" value={formData.price} onChange={e => setFormData({...formData, price: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg" />
          </div>
          <div className="col-span-full md:col-span-1">
            <label className="block text-sm font-medium text-zinc-700 mb-1">Categoria</label>
            <select required value={formData.categoryId} onChange={e => setFormData({...formData, categoryId: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg">
              <option value="">Selecione...</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="col-span-full md:col-span-1">
            <label className="block text-sm font-medium text-zinc-700 mb-1">URL da Imagem (Opcional)</label>
            <input type="url" value={formData.imageUrl} onChange={e => setFormData({...formData, imageUrl: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg" />
          </div>
          <div className="col-span-full">
            <label className="block text-sm font-medium text-zinc-700 mb-1">Descrição</label>
            <textarea value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg" rows={3}></textarea>
          </div>
          <div className="col-span-full flex justify-end gap-2 mt-4">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-zinc-500 hover:bg-zinc-100 rounded-lg">Cancelar</button>
            <button type="submit" className="bg-orange-500 text-white px-6 py-2 rounded-lg font-medium hover:bg-orange-600">Salvar</button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-zinc-100 overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-zinc-50 border-b border-zinc-100">
            <tr>
              <th className="p-4 font-medium text-zinc-500">Produto</th>
              <th className="p-4 font-medium text-zinc-500">Categoria</th>
              <th className="p-4 font-medium text-zinc-500">Preço</th>
              <th className="p-4 font-medium text-zinc-500 w-24">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {products.map(prod => (
              <tr key={prod.id} className="hover:bg-zinc-50">
                <td className="p-4 font-medium text-zinc-900">{prod.name}</td>
                <td className="p-4 text-zinc-500">{categories.find(c => c.id === prod.categoryId)?.name || 'N/A'}</td>
                <td className="p-4 font-medium text-orange-600">R$ {prod.price.toFixed(2)}</td>
                <td className="p-4">
                  <button onClick={() => setItemToDelete(prod.id)} className="text-red-500 hover:text-red-700 p-2">
                    <Trash2 size={18} />
                  </button>
                </td>
              </tr>
            ))}
            {products.length === 0 && (
              <tr><td colSpan={4} className="p-8 text-center text-zinc-500">Nenhum produto cadastrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TablesManager() {
  const { user } = useAuth();
  const [tables, setTables] = useState<any[]>([]);
  const [newTable, setNewTable] = useState('');
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const appUrl = import.meta.env.VITE_APP_URL || window.location.origin;

  useEffect(() => {
    if (!user?.restaurantId) return;
    const fetchTables = async () => {
      const q = query(collection(db, 'tables'), where('restaurantId', '==', user.restaurantId));
      const snapshot = await getDocs(q);
      setTables(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    };
    fetchTables();
  }, [user?.restaurantId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTable.trim() || !user?.restaurantId) return;
    try {
      const docRef = await addDoc(collection(db, 'tables'), {
        restaurantId: user.restaurantId,
        number: newTable
      });
      setTables([...tables, { id: docRef.id, restaurantId: user.restaurantId, number: newTable }]);
      setNewTable('');
    } catch (error) {
      console.error(error);
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      await deleteDoc(doc(db, 'tables', itemToDelete));
      setTables(tables.filter(t => t.id !== itemToDelete));
      setItemToDelete(null);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div>
      <ConfirmModal 
        isOpen={!!itemToDelete} 
        title="Excluir Mesa" 
        message="Tem certeza que deseja excluir esta mesa? O QR Code antigo deixará de funcionar."
        onConfirm={confirmDelete}
        onCancel={() => setItemToDelete(null)}
      />
      <h1 className="text-2xl font-bold text-zinc-900 mb-6">Mesas e QR Codes</h1>
      <form onSubmit={handleAdd} className="flex gap-4 mb-8">
        <input 
          type="text" 
          value={newTable} 
          onChange={e => setNewTable(e.target.value)} 
          placeholder="Número ou Nome da Mesa (ex: 12, Varanda A)" 
          className="flex-1 p-3 rounded-lg border border-zinc-200 focus:ring-2 focus:ring-orange-500 outline-none"
        />
        <button type="submit" className="bg-zinc-900 text-white px-6 py-3 rounded-lg font-medium flex items-center gap-2 hover:bg-zinc-800">
          <Plus size={20} /> Adicionar Mesa
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {tables.map(table => {
          const menuUrl = `${appUrl}/menu/${user?.restaurantId}/${table.number}`;
          return (
            <div key={table.id} className="bg-white rounded-xl shadow-sm border border-zinc-200 p-6 flex flex-col items-center text-center">
              <h3 className="text-xl font-black text-zinc-900 mb-4">Mesa {table.number}</h3>
              <div className="bg-white p-4 rounded-xl border border-zinc-100 shadow-sm mb-4">
                <QRCodeSVG value={menuUrl} size={150} />
              </div>
              <a 
                href={menuUrl} 
                target="_blank" 
                rel="noreferrer"
                className="text-sm text-orange-500 hover:text-orange-600 font-medium mb-4 break-all"
              >
                Acessar Cardápio
              </a>
              <button 
                onClick={() => setItemToDelete(table.id)}
                className="w-full py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 transition-colors font-medium flex justify-center items-center gap-2"
              >
                <Trash2 size={16} /> Remover Mesa
              </button>
            </div>
          );
        })}
        {tables.length === 0 && (
          <div className="col-span-full p-12 text-center text-zinc-500 bg-white rounded-xl border border-zinc-200 border-dashed">
            Nenhuma mesa cadastrada. Adicione sua primeira mesa acima.
          </div>
        )}
      </div>
    </div>
  );
}

