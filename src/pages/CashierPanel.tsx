import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, orderBy, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Calculator, CreditCard, Banknote, QrCode, CheckCircle2 } from 'lucide-react';

interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  notes: string;
}

interface Order {
  id: string;
  tableNumber: string;
  customerName: string;
  items: OrderItem[];
  total: number;
  status: 'new' | 'preparing' | 'ready' | 'delivered' | 'paid' | 'cancelled';
  createdAt: string;
}

export default function CashierPanel() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (!user?.restaurantId) return;

    const q = query(
      collection(db, 'orders'),
      where('restaurantId', '==', user.restaurantId),
      where('status', 'not-in', ['paid', 'cancelled']),
      orderBy('status'),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setOrders(newOrders);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching cashier orders:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user?.restaurantId]);

  const handleTableSelect = (table: string) => {
    setSelectedTable(table);
    setSelectedPaymentMethod(null);
    setShowSuccess(false);
  };

  const closeTable = async () => {
    if (!user?.restaurantId || !selectedTable || !selectedPaymentMethod) return;
    
    setIsClosing(true);
    const tableOrders = orders.filter(o => o.tableNumber === selectedTable);
    if (tableOrders.length === 0) {
      setIsClosing(false);
      return;
    }

    try {
      const batch = writeBatch(db);
      tableOrders.forEach(order => {
        const orderRef = doc(db, 'orders', order.id);
        batch.update(orderRef, {
          status: 'paid',
          paymentMethod: selectedPaymentMethod,
          updatedAt: new Date().toISOString()
        });
      });
      await batch.commit();
      
      setShowSuccess(true);
      setTimeout(() => {
        setShowSuccess(false);
        setSelectedTable(null);
        setSelectedPaymentMethod(null);
      }, 2500);
    } catch (error) {
      console.error("Error closing table:", error);
      alert("Erro ao fechar conta.");
    } finally {
      setIsClosing(false);
    }
  };

  if (loading) return <div className="flex h-screen items-center justify-center bg-zinc-50">Carregando Painel de Pagamento...</div>;

  // Group orders by table
  const tablesMap = new Map<string, Order[]>();
  orders.forEach(order => {
    if (!tablesMap.has(order.tableNumber)) {
      tablesMap.set(order.tableNumber, []);
    }
    tablesMap.get(order.tableNumber)!.push(order);
  });

  const tables = Array.from(tablesMap.keys()).sort();

  return (
    <div className="min-h-screen bg-zinc-50 pb-24">
      <header className="bg-white shadow-sm px-4 py-4 flex justify-between items-center sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="bg-green-100 p-2 rounded-lg text-green-600">
            <Calculator size={28} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-zinc-900">Painel de Pagamento</h1>
            <p className="text-sm text-zinc-500">{user?.name}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <span className="bg-zinc-100 text-zinc-800 text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1">
            {tables.length} Mesas Abertas
          </span>
        </div>
      </header>

      <main className="p-4 max-w-6xl mx-auto flex gap-6 flex-col lg:flex-row">
        {/* Lista de Mesas */}
        <div className="w-full lg:w-1/3 bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
          <div className="p-4 bg-zinc-50 border-b border-zinc-200">
            <h2 className="font-bold text-zinc-900">Mesas Abertas</h2>
          </div>
          <div className="divide-y divide-zinc-100 max-h-[calc(100vh-200px)] overflow-y-auto">
            {tables.length === 0 ? (
              <div className="p-8 text-center text-zinc-500">Nenhuma mesa aberta.</div>
            ) : (
              tables.map(table => {
                const tableOrders = tablesMap.get(table)!;
                const total = tableOrders.reduce((sum, o) => sum + o.total, 0);
                const isSelected = selectedTable === table;

                return (
                  <button
                    key={table}
                    onClick={() => handleTableSelect(table)}
                    className={`w-full text-left p-4 hover:bg-zinc-50 transition-colors flex justify-between items-center ${
                      isSelected ? 'bg-orange-50 border-l-4 border-orange-500' : 'border-l-4 border-transparent'
                    }`}
                  >
                    <div>
                      <h3 className={`font-bold text-lg ${isSelected ? 'text-orange-700' : 'text-zinc-900'}`}>
                        Mesa {table}
                      </h3>
                      <p className="text-xs text-zinc-500">{tableOrders.length} pedido(s)</p>
                    </div>
                    <span className="font-bold text-zinc-900">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(total)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Detalhes da Mesa Selecionada */}
        <div className="w-full lg:w-2/3">
          {selectedTable ? (
            showSuccess ? (
              <div className="bg-white rounded-xl border border-zinc-200 shadow-sm h-full flex flex-col items-center justify-center p-12 text-zinc-900 animate-in fade-in zoom-in duration-300">
                <div className="w-24 h-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-6">
                  <CheckCircle2 size={48} />
                </div>
                <h2 className="text-3xl font-black mb-2">Pagamento Finalizado!</h2>
                <p className="text-zinc-500 text-center text-lg">A comanda da Mesa {selectedTable} foi encerrada com sucesso.</p>
              </div>
            ) : tablesMap.has(selectedTable) ? (
              <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden flex flex-col h-[calc(100vh-140px)]">
                <div className="p-6 bg-zinc-900 text-white flex justify-between items-center shrink-0">
                  <div>
                    <h2 className="text-2xl font-black">Mesa {selectedTable}</h2>
                    <p className="text-zinc-400 text-sm">Fechamento de Conta</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-zinc-400 uppercase tracking-wider font-bold">Total</p>
                    <p className="text-3xl font-black text-green-400">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                        tablesMap.get(selectedTable)!.reduce((sum, o) => sum + o.total, 0)
                      )}
                    </p>
                  </div>
                </div>

                <div className="p-6 overflow-y-auto flex-1">
                  <h3 className="font-bold text-zinc-900 mb-4 border-b border-zinc-100 pb-2">Resumo dos Pedidos</h3>
                  <div className="space-y-6">
                    {tablesMap.get(selectedTable)!.map(order => (
                      <div key={order.id} className="bg-zinc-50 rounded-lg p-4 border border-zinc-100">
                        <div className="flex justify-between items-center mb-3">
                          <span className="text-sm font-bold text-zinc-500">Pedido #{order.id.slice(-6).toUpperCase()}</span>
                          <span className={`text-xs font-bold px-2 py-1 rounded uppercase ${
                            order.status === 'delivered' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                          }`}>
                            {order.status === 'delivered' ? 'Entregue' : 'Pendente'}
                          </span>
                        </div>
                        <ul className="space-y-2">
                          {order.items.map((item, idx) => (
                            <li key={idx} className="flex justify-between text-sm">
                              <span className="text-zinc-700">{item.quantity}x {item.name}</span>
                              <span className="font-medium text-zinc-900">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.price * item.quantity)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-6 bg-zinc-50 border-t border-zinc-200 shrink-0">
                  <h3 className="font-bold text-zinc-900 mb-4">Forma de Pagamento</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <button
                      onClick={() => setSelectedPaymentMethod('pix')}
                      className={`flex flex-col items-center justify-center gap-2 bg-white border-2 p-4 rounded-xl transition-colors group ${
                        selectedPaymentMethod === 'pix' ? 'border-teal-500 bg-teal-50' : 'border-zinc-200 hover:border-teal-500 hover:bg-teal-50'
                      }`}
                    >
                      <QrCode size={32} className={selectedPaymentMethod === 'pix' ? 'text-teal-500' : 'text-zinc-400 group-hover:text-teal-500'} />
                      <span className={`font-bold ${selectedPaymentMethod === 'pix' ? 'text-teal-700' : 'text-zinc-700 group-hover:text-teal-700'}`}>PIX</span>
                    </button>
                    <button
                      onClick={() => setSelectedPaymentMethod('credit')}
                      className={`flex flex-col items-center justify-center gap-2 bg-white border-2 p-4 rounded-xl transition-colors group ${
                        selectedPaymentMethod === 'credit' ? 'border-blue-500 bg-blue-50' : 'border-zinc-200 hover:border-blue-500 hover:bg-blue-50'
                      }`}
                    >
                      <CreditCard size={32} className={selectedPaymentMethod === 'credit' ? 'text-blue-500' : 'text-zinc-400 group-hover:text-blue-500'} />
                      <span className={`font-bold ${selectedPaymentMethod === 'credit' ? 'text-blue-700' : 'text-zinc-700 group-hover:text-blue-700'}`}>Crédito</span>
                    </button>
                    <button
                      onClick={() => setSelectedPaymentMethod('debit')}
                      className={`flex flex-col items-center justify-center gap-2 bg-white border-2 p-4 rounded-xl transition-colors group ${
                        selectedPaymentMethod === 'debit' ? 'border-purple-500 bg-purple-50' : 'border-zinc-200 hover:border-purple-500 hover:bg-purple-50'
                      }`}
                    >
                      <CreditCard size={32} className={selectedPaymentMethod === 'debit' ? 'text-purple-500' : 'text-zinc-400 group-hover:text-purple-500'} />
                      <span className={`font-bold ${selectedPaymentMethod === 'debit' ? 'text-purple-700' : 'text-zinc-700 group-hover:text-purple-700'}`}>Débito</span>
                    </button>
                  </div>
                  
                  {selectedPaymentMethod && (
                    <div className="mt-6 animate-in slide-in-from-bottom-4 fade-in duration-300">
                      <button
                        onClick={closeTable}
                        disabled={isClosing}
                        className="w-full bg-green-600 text-white font-bold py-4 rounded-xl hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 text-lg shadow-md"
                      >
                        {isClosing ? 'Finalizando...' : 'Finalizar Pagamento'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-zinc-200 shadow-sm h-full flex flex-col items-center justify-center p-12 text-zinc-400">
                <Calculator size={64} className="mb-4 opacity-20 animate-pulse" />
                <p className="text-lg font-medium">Processando pagamento...</p>
              </div>
            )
          ) : (
            <div className="bg-white rounded-xl border border-zinc-200 shadow-sm h-full flex flex-col items-center justify-center p-12 text-zinc-400">
              <Calculator size={64} className="mb-4 opacity-20" />
              <p className="text-lg font-medium">Selecione uma mesa para ver os detalhes</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
