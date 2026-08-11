import bcrypt from 'bcrypt';
import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';

export const USER_ROLES = ['customer', 'restaurant_owner'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** The identity carried in a JWT and returned to clients. Never includes the password. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface UserAttributes {
  name: string;
  email: string;
  role: UserRole;
  password: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>;
  toAuthJSON(): AuthUser;
}

export type UserDocument = HydratedDocument<UserAttributes, UserMethods>;
type UserModel = Model<UserAttributes, object, UserMethods>;

const UserSchema = new Schema<UserAttributes, UserModel, UserMethods>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    role: { type: String, enum: USER_ROLES, required: true },
    password: { type: String, required: true, select: false },
  },
  {
    timestamps: true,
  }
);

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
    return;
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

UserSchema.methods.comparePassword = async function (
  this: UserDocument,
  candidatePassword: string
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

UserSchema.methods.toAuthJSON = function (this: UserDocument): AuthUser {
  return {
    id: this._id.toString(),
    email: this.email,
    name: this.name,
    role: this.role,
  };
};

const User = mongoose.model<UserAttributes, UserModel>('User', UserSchema);

export default User;
