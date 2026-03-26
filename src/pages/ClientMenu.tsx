import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { collection, query, where, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ShoppingCart, Plus, Minus, Info } from 'lucide-react';

interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  categoryId: string;
  available: boolean;
}

interface Category {
  id: string;
  name: string;
  order: number;
}

interface CartItem extends Product {
  quantity: number;
  notes: string;
}

export default function ClientMenu() {
  const { restaurantId, tableId } = useParams<{ restaurantId: string; tableId: string }>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderSent, setOrderSent] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      if (!restaurantId) return;

      try {
        const catQuery = query(collection(db, 'categories'), where('restaurantId', '==', restaurantId), where('active', '==', true));
        const prodQuery = query(collection(db, 'products'), where('restaurantId', '==', restaurantId), where('active', '==', true));

        const [catSnapshot, prodSnapshot] = await Promise.all([getDocs(catQuery), getDocs(prodQuery)]);

        const cats = catSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category)).sort((a, b) => a.order - b.order);
        const prods = prodSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));

        setCategories(cats);
        setProducts(prods);
      } catch (error) {
        console.error("Error fetching menu:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [restaurantId]);

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, quantity: 1, notes: '' }];
    });
  };

  const updateQuantity = (id: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === id) {
        const newQ = item.quantity + delta;
        return newQ > 0 ? { ...item, quantity: newQ } : item;
      }
      return item;
    }).filter(item => item.quantity > 0));
  };

  const updateNotes = (id: string, notes: string) => {
    setCart(prev => prev.map(item => item.id === id ? { ...item, notes } : item));
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

  const submitOrder = async () => {
    if (cart.length === 0 || !restaurantId || !tableId) return;
    setIsSubmitting(true);

    try {
      await addDoc(collection(db, 'orders'), {
        restaurantId,
        tableId,
        tableNumber: tableId, // Assuming tableId is the number for simplicity, or we fetch table details
        customerName: customerName || 'Cliente',
        items: cart.map(item => ({
          productId: item.id,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          notes: item.notes
        })),
        total: cartTotal,
        status: 'new',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      setCart([]);
      setIsCartOpen(false);
      setOrderSent(true);
      setTimeout(() => setOrderSent(false), 5000);
    } catch (error) {
      console.error("Error submitting order:", error);
      alert("Erro ao enviar pedido. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return <div className="flex h-screen items-center justify-center bg-zinc-50">Carregando cardápio...</div>;
  }

  return (
    <div className="min-h-screen bg-zinc-50 pb-24">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white shadow-sm px-4 py-4 flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Cardápio Digital</h1>
          <p className="text-sm text-zinc-500">Mesa {tableId}</p>
        </div>
        <button 
          onClick={() => setIsCartOpen(true)}
          className="relative p-2 bg-orange-100 text-orange-600 rounded-full"
        >
          <ShoppingCart size={24} />
          {cart.length > 0 && (
            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full">
              {cart.reduce((sum, item) => sum + item.quantity, 0)}
            </span>
          )}
        </button>
      </header>

      {/* Categories & Products */}
      <main className="p-4 max-w-3xl mx-auto">
        {orderSent && (
          <div className="mb-6 bg-green-100 border border-green-200 text-green-800 px-4 py-3 rounded-xl flex items-center gap-3">
            <Info size={20} />
            <p className="font-medium">Pedido enviado com sucesso! Acompanhe a entrega.</p>
          </div>
        )}

        {categories.map(category => {
          const categoryProducts = products.filter(p => p.categoryId === category.id);
          if (categoryProducts.length === 0) return null;

          return (
            <div key={category.id} className="mb-8">
              <h2 className="text-xl font-bold text-zinc-900 mb-4">{category.name}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {categoryProducts.map(product => (
                  <div key={product.id} className="bg-white rounded-2xl p-4 shadow-sm border border-zinc-100 flex flex-col justify-between">
                    <div className="flex gap-4">
                      {product.imageUrl && (
                        <img src={product.imageUrl} alt={product.name} className="w-24 h-24 object-cover rounded-xl" />
                      )}
                      <div className="flex-1">
                        <h3 className="font-bold text-zinc-900">{product.name}</h3>
                        <p className="text-sm text-zinc-500 mt-1 line-clamp-2">{product.description}</p>
                        <p className="font-bold text-orange-600 mt-2">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.price)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex justify-end">
                      <button
                        onClick={() => addToCart(product)}
                        disabled={!product.available}
                        className="flex items-center gap-2 bg-zinc-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-zinc-800 disabled:opacity-50"
                      >
                        <Plus size={16} />
                        Adicionar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </main>

      {/* Cart Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl animate-in slide-in-from-right">
            <div className="p-4 border-b border-zinc-100 flex justify-between items-center bg-white">
              <h2 className="text-xl font-bold text-zinc-900">Seu Pedido</h2>
              <button onClick={() => setIsCartOpen(false)} className="p-2 text-zinc-500 hover:bg-zinc-100 rounded-full">
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-zinc-500">
                  <ShoppingCart size={48} className="mb-4 opacity-20" />
                  <p>Seu carrinho está vazio</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {cart.map(item => (
                    <div key={item.id} className="flex flex-col gap-3 pb-4 border-b border-zinc-100">
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-bold text-zinc-900">{item.name}</h4>
                          <p className="text-orange-600 font-medium">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.price * item.quantity)}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 bg-zinc-100 rounded-lg p-1">
                          <button onClick={() => updateQuantity(item.id, -1)} className="p-1 bg-white rounded shadow-sm text-zinc-600">
                            <Minus size={16} />
                          </button>
                          <span className="font-bold w-6 text-center">{item.quantity}</span>
                          <button onClick={() => updateQuantity(item.id, 1)} className="p-1 bg-white rounded shadow-sm text-zinc-600">
                            <Plus size={16} />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        placeholder="Observações (ex: sem cebola)"
                        value={item.notes}
                        onChange={(e) => updateNotes(item.id, e.target.value)}
                        className="w-full text-sm p-2 bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-4 bg-white border-t border-zinc-100 shadow-[0_-10px_40px_rgba(0,0,0,0.05)]">
                <div className="mb-4">
                  <label className="block text-sm font-medium text-zinc-700 mb-1">Seu Nome (Opcional)</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Como devemos te chamar?"
                    className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div className="flex justify-between items-center mb-4">
                  <span className="text-zinc-500 font-medium">Total</span>
                  <span className="text-2xl font-bold text-zinc-900">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cartTotal)}
                  </span>
                </div>
                <button
                  onClick={submitOrder}
                  disabled={isSubmitting}
                  className="w-full bg-orange-500 text-white font-bold text-lg py-4 rounded-xl hover:bg-orange-600 transition-colors disabled:opacity-50 flex justify-center items-center"
                >
                  {isSubmitting ? 'Enviando...' : 'Enviar Pedido'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
