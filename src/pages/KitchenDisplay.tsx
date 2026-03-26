import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, orderBy, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Check, Clock, ChefHat } from 'lucide-react';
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

export default function KitchenDisplay() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.restaurantId) return;

    const q = query(
      collection(db, 'orders'),
      where('restaurantId', '==', user.restaurantId),
      where('status', 'in', ['new', 'preparing']),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      
      // Play sound if new order arrived (basic implementation)
      if (newOrders.length > orders.length && orders.length > 0) {
        const audio = new Audio('/notification.mp3');
        audio.play().catch(() => {}); // Ignore if browser blocks autoplay
      }
      
      setOrders(newOrders);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching kitchen orders:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user?.restaurantId, orders.length]);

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

  if (loading) return <div className="flex h-screen items-center justify-center bg-zinc-900 text-white">Carregando KDS...</div>;

  return (
    <div className="min-h-screen bg-zinc-900 text-zinc-100 p-6">
      <header className="flex justify-between items-center mb-8 border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="bg-orange-500 p-2 rounded-lg text-white">
            <ChefHat size={28} />
          </div>
          <h1 className="text-2xl font-bold">Painel da Cozinha (KDS)</h1>
        </div>
        <div className="flex gap-4 text-sm font-medium">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse"></span>
            Novos: {orders.filter(o => o.status === 'new').length}
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-yellow-500"></span>
            Em Preparo: {orders.filter(o => o.status === 'preparing').length}
          </div>
        </div>
      </header>

      <main className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {orders.length === 0 ? (
          <div className="col-span-full flex flex-col items-center justify-center py-20 text-zinc-500">
            <ChefHat size={64} className="mb-4 opacity-20" />
            <p className="text-xl">Nenhum pedido na fila.</p>
          </div>
        ) : (
          orders.map(order => (
            <div 
              key={order.id} 
              className={`flex flex-col rounded-xl overflow-hidden border-2 transition-all ${
                order.status === 'new' 
                  ? 'bg-zinc-800 border-red-500/50 shadow-[0_0_15px_rgba(239,68,68,0.1)]' 
                  : 'bg-zinc-800/50 border-zinc-700'
              }`}
            >
              {/* Card Header */}
              <div className={`p-4 flex justify-between items-start ${order.status === 'new' ? 'bg-red-500/10' : 'bg-zinc-800'}`}>
                <div>
                  <h2 className="text-2xl font-black text-white">Mesa {order.tableNumber}</h2>
                  <p className="text-zinc-400 text-sm">{order.customerName}</p>
                </div>
                <div className="text-right">
                  <div className="flex flex-col items-end gap-1 text-zinc-300 text-sm font-mono bg-zinc-900 px-2 py-1 rounded">
                    <div className="flex items-center gap-1 font-bold text-white">
                      <Clock size={14} />
                      {format(new Date(order.createdAt), 'HH:mm')}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {formatDistanceToNow(new Date(order.createdAt), { addSuffix: true, locale: ptBR })}
                    </div>
                  </div>
                  <span className={`inline-block mt-2 text-xs font-bold px-2 py-1 rounded uppercase tracking-wider ${
                    order.status === 'new' ? 'bg-red-500 text-white' : 'bg-yellow-500 text-zinc-900'
                  }`}>
                    {order.status === 'new' ? 'Novo' : 'Preparo'}
                  </span>
                </div>
              </div>

              {/* Items List */}
              <div className="p-4 flex-1 overflow-y-auto">
                <ul className="space-y-4">
                  {order.items.map((item, idx) => (
                    <li key={idx} className="flex gap-3 border-b border-zinc-700/50 pb-4 last:border-0 last:pb-0">
                      <div className="bg-zinc-700 text-white font-bold w-8 h-8 flex items-center justify-center rounded-lg shrink-0">
                        {item.quantity}x
                      </div>
                      <div>
                        <p className="font-bold text-lg leading-tight text-zinc-100">{item.name}</p>
                        {item.notes && (
                          <p className="text-red-400 text-sm mt-1 font-medium bg-red-400/10 px-2 py-1 rounded border border-red-400/20">
                            ⚠️ {item.notes}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Actions */}
              <div className="p-4 bg-zinc-900 border-t border-zinc-800">
                {order.status === 'new' ? (
                  <button
                    onClick={() => updateStatus(order.id, 'preparing')}
                    className="w-full py-3 rounded-lg font-bold text-zinc-900 bg-yellow-500 hover:bg-yellow-400 transition-colors"
                  >
                    INICIAR PREPARO
                  </button>
                ) : (
                  <button
                    onClick={() => updateStatus(order.id, 'ready')}
                    className="w-full py-3 rounded-lg font-bold text-white bg-green-600 hover:bg-green-500 transition-colors flex items-center justify-center gap-2"
                  >
                    <Check size={20} />
                    MARCAR COMO PRONTO
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </main>
    </div>
  );
}
