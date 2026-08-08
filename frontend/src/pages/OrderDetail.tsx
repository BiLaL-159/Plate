import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { apiGet, apiPatch } from '@/lib/api';

interface OrderItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
}

interface OrderDetailRecord {
  _id: string;
  orderNumber: string;
  status: string;
  // The transitions this customer may cause next, per the API's transition table.
  availableTransitions?: string[];
  createdAt: string;
  restaurant?: { name?: string };
  items: OrderItem[];
  pricing: {
    subtotalCents: number;
    deliveryFeeCents: number;
    serviceFeeCents: number;
    taxCents: number;
    totalCents: number;
  };
  deliveryAddress: {
    name: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}

const formatStatus = (status: string) => status.replace(/_/g, ' ');
const formatCents = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const OrderDetail = () => {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<OrderDetailRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!id) return;
    let isMounted = true;

    apiGet<OrderDetailRecord>(`/api/orders/${id}`)
      .then((response) => {
        if (isMounted) setOrder(response);
      })
      .catch((err) => {
        if (isMounted) setError(err instanceof Error ? err.message : 'Unable to load order');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id]);

  const cancelOrder = async () => {
    if (!id) return;

    setCancelling(true);
    try {
      const updated = await apiPatch<OrderDetailRecord>(`/api/orders/${id}/status`, {
        status: 'cancelled',
      });
      setOrder(updated);
      toast.success('Order cancelled');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to cancel this order');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow pt-24 pb-16">
        <div className="container mx-auto px-6 max-w-3xl">
          <Link to="/orders" className="flex items-center text-muted-foreground hover:text-foreground mb-6 w-fit">
            <ChevronLeft className="h-4 w-4 mr-1" />
            Back to Order History
          </Link>

          {loading ? (
            <div className="h-64 animate-pulse rounded-xl bg-muted" />
          ) : error || !order ? (
            <div className="text-center py-16">
              <h1 className="text-2xl font-bold mb-4">{error || 'Order not found'}</h1>
              <Button asChild>
                <Link to="/orders">Back to Order History</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <h1 className="text-3xl font-bold">{order.orderNumber}</h1>
                <p className="text-muted-foreground">
                  {order.restaurant?.name || 'Restaurant'} &middot;{' '}
                  {new Date(order.createdAt).toLocaleString()}
                </p>
                <span className="capitalize inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-muted mt-2">
                  {formatStatus(order.status)}
                </span>
              </div>

              {order.availableTransitions?.includes('cancelled') && (
                <Button variant="destructive" onClick={cancelOrder} disabled={cancelling}>
                  {cancelling ? 'Cancelling...' : 'Cancel Order'}
                </Button>
              )}

              <Card>
                <CardHeader>
                  <CardTitle>Items</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {order.items.map((item, index) => (
                    <div key={index} className="flex justify-between">
                      <span>
                        {item.quantity}x {item.name}
                      </span>
                      <span>{formatCents(item.unitPriceCents * item.quantity)}</span>
                    </div>
                  ))}

                  <Separator className="my-4" />

                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatCents(order.pricing.subtotalCents)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery Fee</span>
                      <span>{formatCents(order.pricing.deliveryFeeCents)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Service Fee</span>
                      <span>{formatCents(order.pricing.serviceFeeCents)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tax</span>
                      <span>{formatCents(order.pricing.taxCents)}</span>
                    </div>
                  </div>

                  <Separator className="my-4" />

                  <div className="flex justify-between font-semibold">
                    <span>Total</span>
                    <span>{formatCents(order.pricing.totalCents)}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Delivery Address</CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-1">
                  <p>{order.deliveryAddress.name}</p>
                  <p>{order.deliveryAddress.phone}</p>
                  <p>{order.deliveryAddress.line1}</p>
                  {order.deliveryAddress.line2 && <p>{order.deliveryAddress.line2}</p>}
                  <p>
                    {order.deliveryAddress.city}, {order.deliveryAddress.state}{' '}
                    {order.deliveryAddress.postalCode}
                  </p>
                  <p>{order.deliveryAddress.country}</p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default OrderDetail;
