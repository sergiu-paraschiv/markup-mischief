import { Vector } from '@engine/core';
import { FormLayout } from '@game/entities';
import { AuthStateManager } from '@game/services';
import { isUprightPhone } from '@game/screen';
import { SceneLoadedEvent } from '@engine';
import { isPhone } from '@gui';
import { useArrowKeys } from '../menu/keys';
import SignScene from '../SignScene';

export interface LoginSceneCallbacks {
  /** Fills in the form */
  email?: string;
  onLoginSuccess: () => void;
  /** Without it, there is no link to the registration */
  onRegisterRequest?: () => void;
  onSettings?: () => void;
}

interface Action {
  label: string;
  onAction: () => void;
}

const isAvailable = (action: Partial<Action>): action is Action =>
  action.onAction !== undefined;

export default class LoginScene extends SignScene {
  private formLayout: FormLayout;
  private isLoading = false;

  constructor(callbacks: LoginSceneCallbacks) {
    super();

    const inputWidth = isUprightPhone() ? 130 : 200;

    // Create form layout
    this.formLayout = new FormLayout(new Vector(0, 0), {
      title: 'Login',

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
          autocomplete: 'current-password',
        },
      ],
      mainAction: {
        label: 'Login',
        onAction: values => this.handleLogin(values, callbacks.onLoginSuccess),
      },
      secondaryActions: [
        { label: 'Register', onAction: callbacks.onRegisterRequest },
        { label: 'Settings', onAction: callbacks.onSettings },
      ].filter(isAvailable),
    });
    this.formLayout.setInputValue('email', callbacks.email ?? '');
    useArrowKeys(this.formLayout, () => this.formLayout.triggerAutofocus());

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

  private async handleLogin(
    values: Record<string, string>,
    onSuccess: () => void
  ): Promise<void> {
    if (this.isLoading) return;

    const email = values['email'].trim();
    const password = values['password'];

    // Basic validation
    if (!email || !password) {
      this.showError('Enter email and password');
      return;
    }

    if (!this.isValidEmail(email)) {
      this.showError('Invalid email address');
      return;
    }

    // Show loading state
    this.isLoading = true;
    this.hideError();
    this.setButtonsEnabled(false);

    try {
      // Attempt login
      const result = await AuthStateManager.login(email, password);

      if (result.success) {
        // Clear form
        this.formLayout.clearInputs();

        // Call success callback
        onSuccess();
      } else {
        // Show error
        this.formLayout.showError(result.error || 'Login failed');
      }
    } catch (error) {
      console.error('Login error:', error);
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
