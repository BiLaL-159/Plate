import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface AddressValue {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export const EMPTY_ADDRESS: AddressValue = {
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'US',
};

interface AddressFieldsProps {
  value: AddressValue;
  onChange: (value: AddressValue) => void;
  idPrefix?: string;
}

const AddressFields: React.FC<AddressFieldsProps> = ({ value, onChange, idPrefix = 'address' }) => {
  const setField =
    (field: keyof AddressValue) => (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange({ ...value, [field]: e.target.value });
    };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="md:col-span-2">
        <Label htmlFor={`${idPrefix}-line1`}>Address Line 1</Label>
        <Input
          id={`${idPrefix}-line1`}
          value={value.line1}
          onChange={setField('line1')}
          placeholder="123 Main St"
        />
      </div>
      <div className="md:col-span-2">
        <Label htmlFor={`${idPrefix}-line2`}>Address Line 2 (optional)</Label>
        <Input
          id={`${idPrefix}-line2`}
          value={value.line2 || ''}
          onChange={setField('line2')}
          placeholder="Apt, suite, etc."
        />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-city`}>City</Label>
        <Input id={`${idPrefix}-city`} value={value.city} onChange={setField('city')} placeholder="Seattle" />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-state`}>State</Label>
        <Input id={`${idPrefix}-state`} value={value.state} onChange={setField('state')} placeholder="WA" />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-postalCode`}>Postal Code</Label>
        <Input
          id={`${idPrefix}-postalCode`}
          value={value.postalCode}
          onChange={setField('postalCode')}
          placeholder="98101"
        />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-country`}>Country</Label>
        <Input
          id={`${idPrefix}-country`}
          value={value.country}
          onChange={setField('country')}
          placeholder="US"
        />
      </div>
    </div>
  );
};

export default AddressFields;
