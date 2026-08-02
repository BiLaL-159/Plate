import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiGet } from '@/lib/api';

interface OrderSummary {
  _id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  restaurant?: { name?: string };
  pricing: { totalCents: number };
}

const formatStatus = (status: string) => status.replace(/_/g, ' ');

const OrderHistory = () => {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    apiGet<{ orders: OrderSummary[] }>('/api/orders')
      .then((response) => {
        if (isMounted) setOrders(response.orders);
      })
      .catch((err) => {
        if (isMounted) setError(err instanceof Error ? err.message : 'Unable to load orders');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow pt-24 pb-16">
        <div className="container mx-auto px-6">
          <h1 className="text-3xl font-bold mb-8">Order History</h1>

          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="h-24 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-dashed border-muted-foreground/20 p-8 text-center text-muted-foreground">
              {error}
            </div>
          ) : orders.length === 0 ? (
            <div className="text-center py-16">
              <ShoppingBag className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <h2 className="text-xl font-semibold mb-2">No orders yet</h2>
              <p className="text-muted-foreground mb-6">Your placed orders will show up here.</p>
              <Button asChild>
                <Link to="/restaurants">Browse Restaurants</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <Link key={order._id} to={`/orders/${order._id}`}>
                  <Card className="hover:border-primary/50 transition-colors">
                    <CardContent className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                      <div>
                        <div className="font-semibold">{order.orderNumber}</div>
                        <div className="text-sm text-muted-foreground">
                          {order.restaurant?.name || 'Restaurant'} &middot;{' '}
                          {new Date(order.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="capitalize inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-muted">
                          {formatStatus(order.status)}
                        </span>
                        <span className="font-medium">
                          ${(order.pricing.totalCents / 100).toFixed(2)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default OrderHistory;
