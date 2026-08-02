
import React, { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ShoppingBag, DollarSign, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { apiGet } from '@/lib/api';

interface OrderRecord {
  _id: string;
  orderNumber: string;
  status: string;
  customer: string;
  createdAt: string;
  pricing: { totalCents: number };
  deliveryAddress: { name: string };
}

const formatStatus = (status: string) =>
  status
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const Dashboard: React.FC = () => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGet<{ orders: OrderRecord[] }>('/api/orders')
      .then((response) => setOrders(response.orders))
      .catch((error) => toast.error(error instanceof Error ? error.message : 'Unable to load orders'))
      .finally(() => setLoading(false));
  }, []);

  const stats = useMemo(() => {
    const pendingOrders = orders.filter((order) => order.status === 'pending').length;
    const totalRevenueCents = orders
      .filter((order) => order.status !== 'cancelled')
      .reduce((sum, order) => sum + order.pricing.totalCents, 0);
    const customers = new Set(orders.map((order) => order.customer)).size;

    return {
      totalOrders: orders.length,
      pendingOrders,
      totalRevenue: totalRevenueCents / 100,
      customers,
    };
  }, [orders]);

  const recentOrders = orders.slice(0, 5);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">Overview of your restaurant performance</p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
              <ShoppingBag className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '—' : stats.totalOrders}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Pending Orders</CardTitle>
              <ShoppingBag className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '—' : stats.pendingOrders}</div>
              <Link to="/dashboard/orders" className="text-xs text-primary hover:underline">
                View pending orders
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Revenue</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {loading ? '—' : `$${stats.totalRevenue.toFixed(2)}`}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Customers</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{loading ? '—' : stats.customers}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent Orders</CardTitle>
            <CardDescription>Overview of the latest 5 orders</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-muted-foreground">
                    <th className="h-10 px-4 text-left font-medium">Order ID</th>
                    <th className="h-10 px-4 text-left font-medium">Customer</th>
                    <th className="h-10 px-4 text-left font-medium">Date</th>
                    <th className="h-10 px-4 text-right font-medium">Amount</th>
                    <th className="h-10 px-4 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td className="p-4 text-center text-muted-foreground" colSpan={5}>
                        Loading orders...
                      </td>
                    </tr>
                  ) : recentOrders.length === 0 ? (
                    <tr>
                      <td className="p-4 text-center text-muted-foreground" colSpan={5}>
                        No orders yet
                      </td>
                    </tr>
                  ) : (
                    recentOrders.map((order) => (
                      <tr key={order._id} className="border-b">
                        <td className="p-4 align-middle">{order.orderNumber}</td>
                        <td className="p-4 align-middle">{order.deliveryAddress.name}</td>
                        <td className="p-4 align-middle">{new Date(order.createdAt).toLocaleDateString()}</td>
                        <td className="p-4 text-right align-middle">
                          ${(order.pricing.totalCents / 100).toFixed(2)}
                        </td>
                        <td className="p-4 text-right align-middle">
                          <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-muted">
                            {formatStatus(order.status)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex justify-end">
              <Link to="/dashboard/orders">
                <button className="text-sm text-primary hover:underline">View all orders</button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
