import { Vector } from '@engine/core';
import { FormLayout } from '@game/entities';
import { AuthStateManager } from '@game/services';
import { isUprightPhone } from '@game/screen';
import { SceneLoadedEvent } from '@engine';
import { isPhone } from '@gui';
import { useArrowKeys, useEscapeKey } from '../menu/keys';
import SignScene from '../SignScene';

export interface RegisterSceneCallbacks {
  /** Fills in the form */
  email?: string;
  onRegisterSuccess: () => void;
  onLoginRequest: () => void;
}

export default class RegisterScene extends SignScene {
  private formLayout: FormLayout;
  private isLoading = false;

  constructor(callbacks: RegisterSceneCallbacks) {
    super();

    const inputWidth = isUprightPhone() ? 130 : 200;

    // Create form layout
    this.formLayout = new FormLayout(new Vector(0, 0), {
      title: 'Register',

      inputs: [
        {
          key: 'email',
          placeholder: 'Email',
          type: 'email',
          width: inputWidth,
          name: 'email',
          autocomplete: 'username',
          autofocus: true,
        },
        {
          key: 'password',
          placeholder: 'Password',
          type: 'password',
          width: inputWidth,
          name: 'password',
          autocomplete: 'new-password',
        },
        {
          key: 'confirmPassword',
          placeholder: 'Confirm Password',
          type: 'password',
          width: inputWidth,
          name: 'confirmPassword',
          autocomplete: 'new-password',
        },
      ],
      mainAction: {
        label: 'Register',
        onAction: values =>
          this.handleRegister(values, callbacks.onRegisterSuccess),
      },
      secondaryActions: [
        {
          label: 'Login',
          onAction: callbacks.onLoginRequest,
        },
      ],
    });
    this.formLayout.setInputValue('email', callbacks.email ?? '');
    useArrowKeys(this.formLayout, () => this.formLayout.triggerAutofocus());
    useEscapeKey(this, callbacks.onLoginRequest);

    // With room for an error message
    this.setSign(this.formLayout, isUprightPhone() ? 8 : 24);

    // Listen for scene loaded event to trigger autofocus
    this.on(SceneLoadedEvent, () => {
      // On phones this would open the keyboard over the form
      if (!isPhone()) {
        this.formLayout.triggerAutofocus();
      }
    });
  }

  /** What was typed so far, to keep it on the way to another menu */
  get email(): string {
    return this.formLayout.getInputValue('email');
  }

  private async handleRegister(
    values: Record<string, string>,
    onSuccess: () => void
  ): Promise<void> {
    if (this.isLoading) return;

    const email = values['email'].trim();
    const password = values['password'];
    const confirmPassword = values['confirmPassword'];

    // Basic validation
    if (!email || !password || !confirmPassword) {
      this.showError('All fields are required');
      return;
    }

    if (!this.isValidEmail(email)) {
      this.showError('Invalid email address');
      return;
    }

    if (password.length < 8) {
      this.showError('Password must be at least 8 characters');
      return;
    }

    if (password !== confirmPassword) {
      this.showError('Passwords do not match');
      return;
    }

    // Show loading state
    this.isLoading = true;
    this.hideError();
    this.setButtonsEnabled(false);

    try {
      // Attempt registration
      const result = await AuthStateManager.register(email, password);

      if (result.success) {
        // Clear form
        this.formLayout.clearInputs();

        // Call success callback
        onSuccess();
      } else {
        // Show error
        this.formLayout.showError(result.error || 'Registration failed');
      }
    } catch (error) {
      console.error('Registration error:', error);
      this.formLayout.showError('Unexpected error occurred');
    } finally {
      this.isLoading = false;
      this.formLayout.setButtonsEnabled(true);
    }
  }

  private isValidEmail(email: string): boolean {
    // Simple email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private showError(message: string): void {
    this.formLayout.showError(message);
  }

  private hideError(): void {
    this.formLayout.hideError();
  }

  private setButtonsEnabled(enabled: boolean): void {
    this.formLayout.setButtonsEnabled(enabled);
  }
}
