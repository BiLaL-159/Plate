
import React, { useEffect, useState } from 'react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiPatch } from '@/lib/api';

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;

type OrderStatus = (typeof ORDER_STATUSES)[number];

// Statuses only a Courier can move an order out of, which is why an owner sees no action here.
const AWAITS_COURIER: OrderStatus[] = ['ready', 'out_for_delivery'];

interface OrderItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
}

interface OrderRecord {
  _id: string;
  orderNumber: string;
  status: OrderStatus;
  // The transitions this owner may cause next. The API is the authority; there is no
  // client-side transition table.
  availableTransitions: OrderStatus[];
  items: OrderItem[];
  pricing: { totalCents: number };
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
  createdAt: string;
}

const formatStatus = (status: string) =>
  status
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const statusBadgeClass = (status: OrderStatus) => {
  if (status === 'cancelled') return 'bg-red-100 text-red-800';
  if (status === 'delivered') return 'bg-green-100 text-green-800';
  if (status === 'pending') return 'bg-yellow-100 text-yellow-800';
  return 'bg-blue-100 text-blue-800';
};

const Orders: React.FC = () => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  useEffect(() => {
    apiGet<{ orders: OrderRecord[] }>('/api/orders')
      .then((response) => setOrders(response.orders))
      .catch((error) => toast.error(error instanceof Error ? error.message : 'Unable to load orders'))
      .finally(() => setLoading(false));
  }, []);

  const handleStatusChange = async (orderId: string, newStatus: OrderStatus) => {
    setUpdatingOrderId(orderId);
    try {
      const updated = await apiPatch<OrderRecord>(`/api/orders/${orderId}/status`, {
        status: newStatus,
      });
      setOrders((prev) => prev.map((order) => (order._id === orderId ? updated : order)));
      toast.success(`Order marked as ${formatStatus(newStatus)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to update order status');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const toggleOrderDetails = (orderId: string) => {
    setExpandedOrderId(expandedOrderId === orderId ? null : orderId);
  };

  const filteredOrders = orders.filter((order) => {
    const matchesFilter = filter === 'all' || order.status === filter;
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      order.orderNumber.toLowerCase().includes(term) ||
      order.deliveryAddress.name.toLowerCase().includes(term);
    return matchesFilter && matchesSearch;
  });

  const orderTotal = (order: OrderRecord) => order.pricing.totalCents / 100;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Orders</h1>
          <p className="text-muted-foreground">Manage and track customer orders</p>
        </div>

        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <Select value={filter} onValueChange={(value) => setFilter(value as OrderStatus | 'all')}>
            <SelectTrigger className="w-full md:w-[200px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {ORDER_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {formatStatus(status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="relative w-full md:w-auto">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by order # or customer..."
              className="pl-8 w-full md:w-[280px]"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-4">
          {loading ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">Loading orders...</p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No orders found</p>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const availableTransitions = order.availableTransitions || [];

              return (
                <Card key={order._id} className="overflow-hidden">
                  <div className="p-4 cursor-pointer" onClick={() => toggleOrderDetails(order._id)}>
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between">
                      <div className="flex flex-col space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold">{order.orderNumber}</span>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(
                              order.status
                            )}`}
                          >
                            {formatStatus(order.status)}
                          </span>
                        </div>
                        <span className="text-sm text-muted-foreground">{order.deliveryAddress.name}</span>
                      </div>

                      <div className="flex mt-2 md:mt-0 items-center justify-between md:justify-end space-x-4">
                        <span className="text-sm">{new Date(order.createdAt).toLocaleString()}</span>
                        <span className="font-medium">${orderTotal(order).toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  {expandedOrderId === order._id && (
                    <CardContent className="pb-4 border-t">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <h3 className="font-semibold text-sm mb-2">Order Details</h3>
                          <ul className="space-y-2 text-sm">
                            {order.items.map((item, idx) => (
                              <li key={idx} className="flex justify-between">
                                <span>{item.quantity}x {item.name}</span>
                                <span>${((item.unitPriceCents * item.quantity) / 100).toFixed(2)}</span>
                              </li>
                            ))}
                            <li className="flex justify-between font-bold pt-2 border-t">
                              <span>Total</span>
                              <span>${orderTotal(order).toFixed(2)}</span>
                            </li>
                          </ul>
                        </div>

                        <div>
                          <h3 className="font-semibold text-sm mb-2">Customer Information</h3>
                          <div className="space-y-2 text-sm">
                            <p><span className="text-muted-foreground">Name:</span> {order.deliveryAddress.name}</p>
                            <p><span className="text-muted-foreground">Phone:</span> {order.deliveryAddress.phone}</p>
                            <p>
                              <span className="text-muted-foreground">Address:</span> {order.deliveryAddress.line1}
                              {order.deliveryAddress.line2 ? `, ${order.deliveryAddress.line2}` : ''}, {order.deliveryAddress.city}, {order.deliveryAddress.state} {order.deliveryAddress.postalCode}
                            </p>
                          </div>

                          {availableTransitions.length > 0 && (
                            <div className="mt-4 flex space-x-2">
                              {availableTransitions.map((status) => (
                                <Button
                                  key={status}
                                  size="sm"
                                  variant={status === 'cancelled' ? 'destructive' : 'default'}
                                  disabled={updatingOrderId === order._id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStatusChange(order._id, status);
                                  }}
                                >
                                  {status === 'cancelled'
                                    ? 'Cancel'
                                    : `Mark as ${formatStatus(status)}`}
                                </Button>
                              ))}
                            </div>
                          )}

                          {availableTransitions.length === 0 && AWAITS_COURIER.includes(order.status) && (
                            <p className="mt-4 text-xs text-muted-foreground">
                              Waiting on the courier. Delivery is caused by the Courier Simulator,
                              which is not built yet — an owner cannot move an order past Ready.
                            </p>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Orders;
