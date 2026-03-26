import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, orderBy, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { BellRing, CheckCircle2, Clock, UserCircle } from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  notes: string;
}

interface Order {
  id: string;
  tableNumber: string;
  customerName: string;
  items: OrderItem[];
  status: 'new' | 'preparing' | 'ready' | 'delivered' | 'paid' | 'cancelled';
  createdAt: string;
}

export default function WaiterPanel() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.restaurantId) return;

    const q = query(
      collection(db, 'orders'),
      where('restaurantId', '==', user.restaurantId),
      where('status', 'in', ['ready', 'preparing', 'new']),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      
      // Play sound if a new order became 'ready'
      const currentReadyCount = orders.filter(o => o.status === 'ready').length;
      const newReadyCount = newOrders.filter(o => o.status === 'ready').length;
      
      if (newReadyCount > currentReadyCount && orders.length > 0) {
        const audio = new Audio('/notification.mp3');
        audio.play().catch(() => {}); // Ignore if browser blocks autoplay
      }
      
      setOrders(newOrders);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching waiter orders:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user?.restaurantId]);

  const updateStatus = async (orderId: string, newStatus: Order['status']) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: newStatus,
        updatedAt: new Date().toISOString()
      });
    } catch (error) {
      console.error("Error updating order status:", error);
    }
  };

  if (loading) return <div className="flex h-screen items-center justify-center bg-zinc-50">Carregando Painel do Garçom...</div>;

  const readyOrders = orders.filter(o => o.status === 'ready');
  const otherOrders = orders.filter(o => o.status !== 'ready');

  return (
    <div className="min-h-screen bg-zinc-50 pb-24">
      <header className="bg-white shadow-sm px-4 py-4 flex justify-between items-center sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="bg-orange-100 p-2 rounded-lg text-orange-600">
            <UserCircle size={28} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-zinc-900">Painel do Garçom</h1>
            <p className="text-sm text-zinc-500">{user?.name}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <span className="bg-green-100 text-green-800 text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1">
            <BellRing size={14} />
            {readyOrders.length} Prontos
          </span>
        </div>
      </header>

      <main className="p-4 max-w-4xl mx-auto space-y-8">
        {/* Prontos para Entrega */}
        <section>
          <h2 className="text-lg font-bold text-zinc-900 mb-4 flex items-center gap-2">
            <span className="w-2 h-6 bg-green-500 rounded-full"></span>
            Prontos para Entrega
          </h2>
          
          {readyOrders.length === 0 ? (
            <div className="bg-white rounded-xl p-8 text-center border border-zinc-100 shadow-sm text-zinc-500">
              Nenhum pedido pronto no momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {readyOrders.map(order => (
                <div key={order.id} className="bg-white rounded-xl border-2 border-green-500 shadow-md overflow-hidden">
                  <div className="bg-green-50 p-4 border-b border-green-100 flex justify-between items-start">
                    <div>
                      <h3 className="text-2xl font-black text-green-900">Mesa {order.tableNumber}</h3>
                      <p className="text-green-700 text-sm font-medium">{order.customerName}</p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <span className="bg-green-500 text-white text-xs font-bold px-2 py-1 rounded uppercase">Pronto</span>
                      <div className="flex flex-col items-end text-green-800 text-xs font-mono bg-green-100 px-2 py-1 rounded">
                        <div className="flex items-center gap-1 font-bold">
                          <Clock size={12} />
                          {format(new Date(order.createdAt), 'HH:mm')}
                        </div>
                        <span className="text-[10px] opacity-80">
                          {formatDistanceToNow(new Date(order.createdAt), { addSuffix: true, locale: ptBR })}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="p-4">
                    <ul className="space-y-2 mb-4">
                      {order.items.map((item, idx) => (
                        <li key={idx} className="flex justify-between text-sm text-zinc-700">
                          <span className="font-medium">{item.quantity}x {item.name}</span>
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => updateStatus(order.id, 'delivered')}
                      className="w-full bg-green-600 text-white font-bold py-3 rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 size={20} />
                      ENTREGUE
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Em Andamento */}
        <section>
          <h2 className="text-lg font-bold text-zinc-900 mb-4 flex items-center gap-2">
            <span className="w-2 h-6 bg-yellow-500 rounded-full"></span>
            Em Andamento
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {otherOrders.map(order => (
              <div key={order.id} className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-zinc-100 flex justify-between items-center bg-zinc-50">
                  <div>
                    <h3 className="text-lg font-bold text-zinc-900">Mesa {order.tableNumber}</h3>
                    <p className="text-zinc-500 text-sm">{order.customerName}</p>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-bold px-2 py-1 rounded uppercase ${
                      order.status === 'new' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {order.status === 'new' ? 'Novo' : 'Preparo'}
                    </span>
                  </div>
                </div>
                <div className="p-4 bg-white">
                  <ul className="space-y-1 text-sm text-zinc-600">
                    {order.items.map((item, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="font-bold text-zinc-900">{item.quantity}x</span>
                        <span className="truncate">{item.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
