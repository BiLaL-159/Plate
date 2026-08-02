
import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShoppingBag, ArrowLeft, CheckCircle } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { useAuth } from '@/contexts/AuthContext';
import { apiPost } from '@/lib/api';
import AddressFields, { AddressValue, EMPTY_ADDRESS } from '@/components/forms/AddressFields';

interface CartItem {
  item: {
    id: string;
    name: string;
    price: number;
    image: string;
    description: string;
  };
  quantity: number;
}

interface CheckoutState {
  cartItems: CartItem[];
  restaurantName: string;
  restaurantId: string;
}

interface CreatedOrder {
  _id: string;
  orderNumber: string;
  status: string;
}

const Checkout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [isProcessing, setIsProcessing] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<CreatedOrder | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState<AddressValue>(EMPTY_ADDRESS);

  const checkoutState = location.state as CheckoutState;

  if (!checkoutState || !checkoutState.cartItems || checkoutState.cartItems.length === 0) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow pt-24 pb-16 flex items-center justify-center">
          <div className="text-center max-w-md mx-auto px-4">
            <ShoppingBag className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h1 className="text-2xl font-bold mb-2">Your cart is empty</h1>
            <p className="text-muted-foreground mb-6">You haven't added any items to your cart yet.</p>
            <Button onClick={() => navigate('/restaurants')}>
              Browse Restaurants
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { cartItems, restaurantName, restaurantId } = checkoutState;

  const subtotal = cartItems.reduce((total, item) =>
    total + (item.item.price * item.quantity), 0
  );
  const deliveryFee = 2.99;
  const serviceFee = subtotal * 0.05; // 5% service fee
  const tax = subtotal * 0.08; // 8% tax
  const total = subtotal + deliveryFee + serviceFee + tax;

  const handleBackToRestaurant = () => {
    navigate(`/restaurants/${restaurantId}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fullName || !phone || !address.line1 || !address.city || !address.state || !address.postalCode || !address.country) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsProcessing(true);

    try {
      const order = await apiPost<CreatedOrder>('/api/orders', {
        restaurantId,
        items: cartItems.map((cartItem) => ({
          menuItemId: cartItem.item.id,
          name: cartItem.item.name,
          quantity: cartItem.quantity,
          unitPriceCents: Math.round(cartItem.item.price * 100),
        })),
        deliveryAddress: {
          name: fullName,
          phone,
          ...address,
        },
        pricing: {
          deliveryFeeCents: Math.round(deliveryFee * 100),
          serviceFeeCents: Math.round(serviceFee * 100),
          taxCents: Math.round(tax * 100),
          currency: 'USD',
        },
      });

      setCreatedOrder(order);
      toast.success("Order placed successfully!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to place order');
    } finally {
      setIsProcessing(false);
    }
  };

  if (createdOrder) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow pt-24 pb-16 flex items-center justify-center">
          <div className="text-center max-w-md mx-auto px-4">
            <CheckCircle className="mx-auto h-16 w-16 text-green-500 mb-6" />
            <h1 className="text-3xl font-bold mb-2">Order Confirmed!</h1>
            <p className="text-lg text-muted-foreground mb-2">
              Thank you for your order from {restaurantName}. Your food is being prepared.
            </p>
            <p className="text-sm text-muted-foreground mb-8">
              Order #{createdOrder.orderNumber} &middot; Status: {createdOrder.status}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button onClick={() => navigate(`/orders/${createdOrder._id}`)}>
                View Order
              </Button>
              <Button variant="outline" onClick={() => navigate('/restaurants')}>
                Browse More Restaurants
              </Button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow pt-16 pb-16">
        <div className="container mx-auto px-6 py-8">
          <button
            onClick={handleBackToRestaurant}
            className="flex items-center text-muted-foreground hover:text-foreground mb-6"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to {restaurantName}
          </button>

          <h1 className="text-3xl font-bold mb-2">Checkout</h1>
          {user && (
            <p className="text-sm text-muted-foreground mb-8">Ordering as {user.email}</p>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <form onSubmit={handleSubmit}>
                <div className="border rounded-lg p-6 mb-6">
                  <h2 className="text-xl font-semibold mb-4">Delivery Information</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div className="space-y-2">
                      <Label htmlFor="fullName">Full Name</Label>
                      <Input
                        id="fullName"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="John Doe"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone Number</Label>
                      <Input
                        id="phone"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="(123) 456-7890"
                      />
                    </div>
                  </div>
                  <AddressFields value={address} onChange={setAddress} idPrefix="checkout-address" />
                </div>

                <div className="border rounded-lg p-6 text-sm text-muted-foreground">
                  Payment is due at delivery for now — online payment is coming in a later update.
                </div>

                <Button
                  type="submit"
                  className="w-full mt-6"
                  size="lg"
                  disabled={isProcessing}
                >
                  {isProcessing ?
                    'Placing order...' :
                    `Complete Order • $${total.toFixed(2)}`
                  }
                </Button>
              </form>
            </div>

            <div className="lg:col-span-1">
              <div className="border rounded-lg p-6 sticky top-24">
                <h2 className="text-xl font-semibold mb-4">Order Summary</h2>
                <div className="space-y-4 mb-6 max-h-80 overflow-y-auto">
                  {cartItems.map((cartItem, index) => (
                    <div key={index} className="flex justify-between items-center">
                      <div className="flex items-center">
                        <span className="font-medium mr-2">{cartItem.quantity}x</span>
                        <span>{cartItem.item.name}</span>
                      </div>
                      <span>${(cartItem.item.price * cartItem.quantity).toFixed(2)}</span>
                    </div>
                  ))}
                </div>

                <Separator className="my-4" />

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>${subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery Fee</span>
                    <span>${deliveryFee.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Service Fee</span>
                    <span>${serviceFee.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tax</span>
                    <span>${tax.toFixed(2)}</span>
                  </div>
                </div>

                <Separator className="my-4" />

                <div className="flex justify-between font-semibold">
                  <span>Total</span>
                  <span>${total.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Checkout;
