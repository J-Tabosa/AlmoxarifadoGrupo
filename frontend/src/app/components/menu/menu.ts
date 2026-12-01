import { MODO_API } from '../../core/modo-api';
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Cabeçalho e navegação principal da aplicação. */
@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './menu.html',
  styleUrl: './menu.css',
})
export class Menu { readonly modoApi = inject(MODO_API); }
