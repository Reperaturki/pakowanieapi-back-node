import { Request } from 'express';

async function validateSignUpForm(form: Request['body']): Promise<string[]> {
    const errors = [];

    const login = validateLogin(form.login);
    if (login instanceof Error) {
        errors.push(login.message);
    }

    const firstName = validateFirstName(form.firstName);
    if (firstName instanceof Error) {
        errors.push(firstName.message);
    }

    const lastName = validateLastName(form.lastName);
    if (lastName instanceof Error) {
        errors.push(lastName.message);
    }

    const password = validatePasswords(form.password, form.rePassword);
    if (password instanceof Error) {
        errors.push(password.message);
    }

    return errors;
}

function validateLogin(login: string) {
    if (!login) {
        return new Error('Login must be provided!');
    }
}

function validateFirstName(firstName: string) {
    if (!firstName) {
        return new Error('First name must be provided!');
    }
}

function validateLastName(lastName: string) {
    if (!lastName) {
        return new Error('Last name must be provided!');
    }
}

function validatePasswords(password: string, rePassword: string) {
    if (!password) {
        return new Error('Password must be provided!');
    }
    if (!rePassword) {
        return new Error('Re password must be provided!');
    }
    if (password.trim().length < 8) {
        return new Error('Password cannot be shorter than 8 characters');
    }
    if (!/[a-z]+/.test(password.trim())) {
        return new Error('Password must contain a lowercase letter!');
    }
    if (!/[A-Z]+/.test(password.trim())) {
        return new Error('Password must contain a uppercase letter!');
    }
    if (!/[0-9]+/.test(password.trim())) {
        return new Error('Password must contain a number!');
    }
    if (!/[`!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~]+/.test(password.trim())) {
        return new Error('Password must contain a special character!');
    }
    if (password.trim() !== rePassword.trim()) {
        return new Error('Passwords do not match');
    }
}

export default {
    validateSignUpForm,
    validatePasswords,
};
